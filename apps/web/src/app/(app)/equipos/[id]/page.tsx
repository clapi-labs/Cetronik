"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useApi } from "@/lib/useApi";
import { dateOnly, dateTime, daysLabel, daysSince, money, phoneLabel, STATUS_LABEL, waLink } from "@/lib/format";
import type { OrderDetail } from "@/lib/types";
import { ErrorBox, Spinner, StatusBadge, Tape } from "@/components/ui";

const QUOTE_STATUS: Record<string, string> = {
  SENT: "Enviada",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  COUNTERED: "El cliente pidió ajustar el precio",
  SUPERSEDED: "Reemplazada por una nueva",
};

export default function EquipoPage() {
  const { id } = useParams<{ id: string }>();
  const { data: o, error, loading, reload } = useApi<OrderDetail>(`/orders/${id}`);

  return (
    <>
      <header className="topbar">
        <Link href="/" className="muted" style={{ fontSize: "0.9rem" }}>← Equipos</Link>
      </header>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !o && <Spinner />}
      {o && (
        <div className="stack">
          <div className="row" style={{ gap: 14 }}>
            <Tape code={o.code} big />
            <div>
              <StatusBadge status={o.status} />
              <p className="muted" style={{ fontSize: "0.85rem", marginTop: 4 }}>
                Recibido {daysLabel(daysSince(o.receivedAt))}
              </p>
            </div>
          </div>

          <section className="card">
            <h2>Cliente</h2>
            <p style={{ fontWeight: 650 }}>{o.customer.fullName}</p>
            <p className="muted num">{phoneLabel(o.customer.phone)}</p>
            <div className="row" style={{ marginTop: 10 }}>
              <a className="btn small" href={`tel:${o.customer.phone}`}>Llamar</a>
              <a className="btn small ghost" href={waLink(o.customer.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            </div>
            {o.deliveredByName && (
              <p className="muted" style={{ marginTop: 10, fontSize: "0.9rem" }}>
                Lo entregó: {o.deliveredByName}
                {o.deliveredByPhone ? ` · ${phoneLabel(o.deliveredByPhone)}` : ""}
              </p>
            )}
          </section>

          <section className="card">
            <h2>Equipo</h2>
            <dl className="kv">
              <dt>Tipo</dt><dd>{o.deviceType}</dd>
              {o.brand && (<><dt>Marca</dt><dd>{o.brand}</dd></>)}
              {o.model && (<><dt>Modelo</dt><dd>{o.model}</dd></>)}
              <dt>Falla</dt><dd>{o.fault}</dd>
              {o.accessories && (<><dt>Accesorios</dt><dd>{o.accessories}</dd></>)}
              {o.returnReason && (<><dt>Motivo de devolución</dt><dd>{o.returnReason}</dd></>)}
            </dl>
          </section>

          <section className="card">
            <h2>Dinero</h2>
            <dl className="kv">
              <dt>Abono</dt>
              <dd>
                {o.depositAmount ? (
                  <span className={`dep ${o.depositPaid ? "ok" : "pending"} num`}>
                    {money(o.depositAmount)} · {o.depositPaid ? "recibido" : "pendiente"}
                  </span>
                ) : (
                  <span className="muted">Sin abono</span>
                )}
              </dd>
              <dt>Precio acordado</dt>
              <dd className="num">{o.finalPrice ? money(o.finalPrice) : <span className="muted">Aún sin aprobar</span>}</dd>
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
          </section>

          {o.quotes.length > 0 && (
            <section className="card">
              <h2>Cotizaciones</h2>
              {[...o.quotes].reverse().map((q) => (
                <div key={q.id} className="quote">
                  <div className="row between">
                    <b>Versión {q.version}</b>
                    <b className="num">{money(q.total)}</b>
                  </div>
                  <p className="muted num" style={{ fontSize: "0.88rem" }}>
                    Mano de obra {money(q.laborCost)} · Repuestos {money(q.partsCost)}
                  </p>
                  <p style={{ fontSize: "0.9rem" }}>{QUOTE_STATUS[q.status] ?? q.status}</p>
                  {q.clientNote && <p className="muted" style={{ fontSize: "0.9rem" }}>“{q.clientNote}”</p>}
                  {q.notes && <p className="muted" style={{ fontSize: "0.9rem" }}>{q.notes}</p>}
                </div>
              ))}
            </section>
          )}

          <section className="card">
            <h2>Historial</h2>
            <ul className="timeline">
              {[...o.events].reverse().map((e) => (
                <li key={e.id}>
                  <div>{e.toStatus && e.type === "STATUS_CHANGE" ? STATUS_LABEL[e.toStatus] : e.note ?? e.type}</div>
                  {e.type === "STATUS_CHANGE" && e.note && <div className="muted" style={{ fontSize: "0.88rem" }}>{e.note}</div>}
                  <div className="when">{dateTime(e.at)}</div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
