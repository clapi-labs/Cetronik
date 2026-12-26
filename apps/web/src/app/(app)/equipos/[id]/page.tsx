"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ChevronDown, MessageSquare, Pencil, Phone } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { addDays, dateOnly, formText, dateTime, daysLabel, daysSince, money, phoneLabel, STATUS_LABEL, todayBogota, whoName } from "@/lib/format";
import type { OrderDetail } from "@/lib/types";
import { ErrorBox, Spinner, Tape, UrgencyBadge } from "@/components/ui";
import { OrderActions, DepositEditor, balanceOf } from "@/components/OrderActions";
import { OrderCosts } from "@/components/OrderCosts";
import { Photos } from "@/components/Photos";
import { ReminderCard } from "@/components/Reminders";
import { OutboxCard } from "@/components/SendWhatsApp";
import { useManualWhatsApp } from "@/lib/me";
import { waLink } from "@/lib/format";
import { OrderSteps } from "@/components/Stepper";

const QUOTE_STATUS: Record<string, string> = {
  SENT: "Enviada",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  SUPERSEDED: "Reemplazada por una nueva",
};

export default function EquipoPage() {
  const { id } = useParams<{ id: string }>();
  const { data: o, error, loading, reload } = useApi<OrderDetail>(`/orders/${id}`);
  const manual = useManualWhatsApp();
  const [day, setDay] = useState("");
  const [saving, setSaving] = useState(false);
  const [urgencyError, setUrgencyError] = useState<string | null>(null);

  async function saveNeededBy(value: string | null) {
    setSaving(true);
    setUrgencyError(null);
    try {
      await api(`/orders/${id}/needed-by`, { method: "PATCH", body: JSON.stringify({ neededBy: value }) });
      setDay("");
      await reload();
    } catch (e) {
      setUrgencyError(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setSaving(false);
    }
  }
  const [history, setHistory] = useState(false);
  const [editing, setEditing] = useState<"customer" | "device" | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  async function saveEdit(e: FormEvent<HTMLFormElement>, fields: string[]) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body: Record<string, string | null> = {};
    for (const k of fields) body[k] = formText(f, k).trim() || null;
    // Obligatorios y de cliente: se mandan como texto (el servidor valida y explica el error).
    for (const k of ["deviceType", "fault", "customerName", "customerPhone"]) if (k in body) body[k] = formText(f, k).trim();
    setEditBusy(true);
    setEditError(null);
    try {
      await api(`/orders/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      setEditing(null);
      await reload();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setEditBusy(false);
    }
  }
  function startEdit(which: "customer" | "device") {
    setEditError(null);
    setEditing(which);
  }
  const open = o ? ["RECEIVED", "QUOTE_SENT", "IN_REPAIR"].includes(o.status) : false;
  // Mientras el cliente no responda, el precio que guía es el que se le dio (aún no es el acordado).
  const pending = o?.status === "QUOTE_SENT" ? (o.quotes.at(-1)?.total ?? null) : null;
  const editable = o ? !["DELIVERED", "RECYCLED"].includes(o.status) : false;

  return (
    <>
      <header className="topbar">
        <h1 className="sr-only">{o ? `Equipo ${o.code}` : "Equipo"}</h1>
        <Link href="/" className="muted back">← Equipos</Link>
      </header>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !o && <Spinner />}
      {o && (
        <div className="stack">
          <section className="card hero" aria-label="Estado del equipo">
            <div className="row" style={{ gap: 14, alignItems: "flex-start" }}>
              <Tape code={o.code} big />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="title">{o.deviceType}{o.brand ? ` ${o.brand}` : ""}{o.model ? ` · ${o.model}` : ""}</div>
                <p className="muted" style={{ fontSize: "0.85rem" }}>
                  {STATUS_LABEL[o.status]} · llegó {daysLabel(daysSince(o.receivedAt))}
                </p>
              </div>
            </div>
            {o.neededBy && <div><UrgencyBadge neededBy={o.neededBy} urgency={o.urgency} /></div>}
          </section>

          {o.outbox.length > 0 && (
            <section className="stack" aria-labelledby="outbox-title">
              <h2 className="rmd-h" id="outbox-title">Por enviar al cliente</h2>
              {o.outbox.map((m) => <OutboxCard key={m.id} m={m} onChanged={reload} compact />)}
            </section>
          )}

          <OrderActions o={o} onChanged={reload} />

          <section className="card" aria-label="Paso a paso">
            <OrderSteps o={o} />
          </section>

          <section className="card" aria-label="Cliente">
            <div className="row between">
              <h2>Cliente</h2>
              {editable && editing !== "customer" && (
                <button className="btn small ghost" onClick={() => startEdit("customer")} aria-label="Editar cliente"><Pencil size={14} aria-hidden /> Editar</button>
              )}
            </div>
            {editing === "customer" ? (
              <form className="stack" onSubmit={(e) => saveEdit(e, ["customerName", "customerPhone", "deliveredByName", "deliveredByPhone"])}>
                {editError && <div className="error" role="alert">{editError}</div>}
                <label className="field">Nombre
                  <input className="input" name="customerName" defaultValue={o.customer.fullName} required maxLength={100} />
                </label>
                <label className="field">Celular
                  <input className="input" name="customerPhone" inputMode="tel" defaultValue={phoneLabel(o.customer.phone)} required />
                </label>
                <label className="field">Quién lo entregó (opcional)
                  <input className="input" name="deliveredByName" defaultValue={o.deliveredByName ?? ""} maxLength={100} />
                </label>
                <label className="field">Celular de quien lo entregó (opcional)
                  <input className="input" name="deliveredByPhone" inputMode="tel" defaultValue={o.deliveredByPhone ? phoneLabel(o.deliveredByPhone) : ""} />
                </label>
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn small" disabled={editBusy}>{editBusy ? "Guardando…" : "Guardar"}</button>
                  <button type="button" className="btn small ghost" onClick={() => setEditing(null)}>Cancelar</button>
                </div>
              </form>
            ) : (
            <>
            <p style={{ fontWeight: 650 }}>{o.customer.fullName}</p>
            <p className="muted num" style={{ fontSize: "0.88rem" }}>{phoneLabel(o.customer.phone)}</p>
            <div className="row" style={{ marginTop: 10, gap: 8 }}>
              {manual ? (
                <a className="btn small" {...waLink(o.customer.phone)}><MessageSquare size={14} aria-hidden /> WhatsApp</a>
              ) : (
                <Link className="btn small" href={`/conversaciones?tel=${encodeURIComponent(o.customer.phone)}`}><MessageSquare size={14} aria-hidden /> Abrir chat</Link>
              )}
              <a className="btn small ghost" href={`tel:${o.customer.phone}`}><Phone size={14} aria-hidden /> Llamar</a>
            </div>
            {o.deliveredByName && (
              <p className="muted" style={{ marginTop: 10, fontSize: "0.9rem" }}>
                Lo entregó: {o.deliveredByName}
                {o.deliveredByPhone ? ` · ${phoneLabel(o.deliveredByPhone)}` : ""}
              </p>
            )}
            </>
            )}
          </section>

          {(open || o.neededBy) && (
            <section className="card">
              <h2>Urgencia</h2>
              <p style={{ fontWeight: 650 }}>
                {o.neededBy ? <UrgencyBadge neededBy={o.neededBy} urgency={o.urgency ?? "SCHEDULED"} /> : <span className="muted">Sin fecha límite</span>}
              </p>
              {open && (
                <>
                  <div className="urgency-form">
                    <button className="btn small ghost" disabled={saving} onClick={() => saveNeededBy(todayBogota())}>Para hoy</button>
                    <button className="btn small ghost" disabled={saving} onClick={() => saveNeededBy(addDays(todayBogota(), 1))}>Para mañana</button>
                  </div>
                  <div className="urgency-form">
                    <input className="input" type="date" min={todayBogota()} value={day} onChange={(e) => setDay(e.target.value)} aria-label="Fecha límite" />
                    <button className="btn small" disabled={saving || !day} onClick={() => saveNeededBy(day)}>Guardar fecha</button>
                    {o.neededBy && <button className="btn small ghost" disabled={saving} onClick={() => saveNeededBy(null)}>Quitar</button>}
                  </div>
                  {urgencyError && <p className="error" role="alert" style={{ marginTop: 8 }}>{urgencyError}</p>}
                </>
              )}
            </section>
          )}

          <section className="card">
            <div className="row between">
              <h2>Equipo</h2>
              {editable && editing !== "device" && (
                <button className="btn small ghost" onClick={() => startEdit("device")} aria-label="Editar equipo"><Pencil size={14} aria-hidden /> Editar</button>
              )}
            </div>
            {editing === "device" ? (
              <form className="stack" onSubmit={(e) => saveEdit(e, ["deviceType", "brand", "model", "fault", "accessories"])}>
                {editError && <div className="error" role="alert">{editError}</div>}
                <label className="field">Tipo de equipo
                  <input className="input" name="deviceType" defaultValue={o.deviceType} required maxLength={60} />
                </label>
                <div className="grid2">
                  <label className="field">Marca
                    <input className="input" name="brand" defaultValue={o.brand ?? ""} maxLength={60} />
                  </label>
                  <label className="field">Modelo
                    <input className="input" name="model" defaultValue={o.model ?? ""} maxLength={60} />
                  </label>
                </div>
                <label className="field">Falla
                  <textarea className="input" name="fault" defaultValue={o.fault} required maxLength={500} rows={3} />
                </label>
                <label className="field">Accesorios (opcional)
                  <input className="input" name="accessories" defaultValue={o.accessories ?? ""} maxLength={200} />
                </label>
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn small" disabled={editBusy}>{editBusy ? "Guardando…" : "Guardar"}</button>
                  <button type="button" className="btn small ghost" onClick={() => setEditing(null)}>Cancelar</button>
                </div>
              </form>
            ) : (
              <dl className="kv">
                <dt>Tipo</dt><dd>{o.deviceType}</dd>
                {o.brand && (<><dt>Marca</dt><dd>{o.brand}</dd></>)}
                {o.model && (<><dt>Modelo</dt><dd>{o.model}</dd></>)}
                <dt>Falla</dt><dd>{o.fault}</dd>
                {o.accessories && (<><dt>Accesorios</dt><dd>{o.accessories}</dd></>)}
                {o.returnReason && (<><dt>Motivo de devolución</dt><dd>{o.returnReason}</dd></>)}
              </dl>
            )}
          </section>

          <Photos orderId={o.id} photos={o.photos} onChange={reload} />

          {o.reminders.length > 0 && (
            <section className="card" aria-labelledby="rem-title">
              <h2 id="rem-title">Recordatorios</h2>
              <div className="stack">
                {o.reminders.map((r) => (
                  <ReminderCard key={r.id} r={r} onChanged={reload} compact />
                ))}
              </div>
            </section>
          )}

          <section className="card" aria-labelledby="money-title">
            <h2 id="money-title">Dinero</h2>
            <div className="money3">
              <div>
                <span className="k">Abono</span>
                <b className={o.depositAmount ? (o.depositPaid ? "ok" : "warn") : ""}>{o.depositAmount ? money(o.depositAmount) : "—"}</b>
                <small>{o.depositAmount ? (o.depositPaid ? "recibido" : "pendiente") : "sin abono"}</small>
              </div>
              <div>
                <span className="k">Precio</span>
                <b className={pending ? "warn" : ""}>{pending ? money(pending) : o.finalPrice ? money(o.finalPrice) : "—"}</b>
                <small>{pending ? "por aceptar" : o.finalPrice ? "acordado" : "sin precio"}</small>
              </div>
              <div>
                <span className="k">Saldo</span>
                <b>{o.finalPrice && !pending ? money(balanceOf(o)) : "—"}</b>
                <small>{o.status === "DELIVERED" ? "al entregar" : "por cobrar"}</small>
              </div>
            </div>
            <DepositEditor o={o} onChanged={reload} />
            {(o.payNow !== null || o.payments.length > 0) && (
              <dl className="kv" style={{ marginTop: 12 }}>
                {o.payNow !== null && (<><dt>Pago</dt><dd>{o.payNow ? "El cliente paga ahora" : "El cliente paga después"}</dd></>)}
                {o.payments.length > 0 && (
                  <>
                    <dt>Pagos</dt>
                    <dd>
                      {o.payments.map((p) => (
                        <div key={p.id} className="num">
                          {p.kind === "DEPOSIT" ? "Abono" : "Saldo"} {money(p.amount)} · {dateOnly(p.paidAt)}
                        </div>
                      ))}
                    </dd>
                  </>
                )}
              </dl>
            )}
          </section>

          <OrderCosts o={o} onChanged={reload} />

          {o.quotes.length > 0 && (
            <section className="card">
              <h2>Cotizaciones</h2>
              {[...o.quotes].reverse().map((q) => (
                <div key={q.id} className="quote">
                  <div className="row between">
                    <b>Versión {q.version}</b>
                    <b className="num">{money(q.total)}</b>
                  </div>
                  <p style={{ fontSize: "0.9rem" }}>{QUOTE_STATUS[q.status] ?? q.status}</p>
                  {q.clientNote && <p className="muted" style={{ fontSize: "0.9rem" }}>“{q.clientNote}”</p>}
                  {q.notes && <p className="muted" style={{ fontSize: "0.9rem" }}>{q.notes}</p>}
                </div>
              ))}
            </section>
          )}

          <section className="card">
            <h2>
              <button className="fold" aria-expanded={history} onClick={() => setHistory((h) => !h)}>
                Todo el historial ({o.events.length})
                <ChevronDown size={16} aria-hidden style={{ transform: history ? "rotate(180deg)" : undefined }} />
              </button>
            </h2>
            {history && (
            <ul className="timeline" style={{ marginTop: 12 }}>
              {[...o.events].reverse().map((e) => (
                <li key={e.id}>
                  <div>{e.toStatus && e.type === "STATUS_CHANGE" ? STATUS_LABEL[e.toStatus] : e.note ?? e.type}</div>
                  {e.type === "STATUS_CHANGE" && e.note && <div className="muted" style={{ fontSize: "0.88rem" }}>{e.note}</div>}
                  <div className="when">
                    {dateTime(e.at)}
                    {whoName(e.actor) && ` · ${whoName(e.actor)}`}
                  </div>
                </li>
              ))}
            </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
