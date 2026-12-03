"use client";
import { MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { dateTime, money, phoneLabel, waLink } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import type { ReminderItem, ReminderKind, ReminderView, RemindersResponse } from "@/lib/types";
import { ErrorBox, Spinner, Tape } from "@/components/ui";

const VIEWS: { key: ReminderView; label: string; empty: string }[] = [
  { key: "due", label: "Pendientes", empty: "No tienes recordatorios pendientes. Aquí aparecen las cotizaciones sin respuesta y los equipos sin retirar." },
  { key: "upcoming", label: "Próximos", empty: "No hay recordatorios programados." },
  { key: "history", label: "Historial", empty: "Todavía no has atendido ni descartado recordatorios." },
];

const TITLE: Record<ReminderKind, string> = {
  QUOTE_DAILY: "Cotización sin respuesta",
  PICKUP_30D: "Equipo sin retirar (30 días)",
  PICKUP_FINAL_60D: "Aviso final de retiro (60 días)",
  AUTO_RECYCLE: "Reciclar el equipo",
};

const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? n;
const device = (o: ReminderItem["order"]) => [o.deviceType, o.brand].filter(Boolean).join(" ");

function hint(r: ReminderItem): string {
  const who = firstName(r.customer.fullName);
  switch (r.kind) {
    case "QUOTE_DAILY":
      return `${who} no ha respondido la cotización${r.order.amount ? ` de ${money(r.order.amount)}` : ""}. Escríbele o llámale para saber si la aprueba.`;
    case "PICKUP_30D":
      return `Recuérdale a ${who} que su equipo está listo y sigue esperando que lo retire.`;
    case "PICKUP_FINAL_60D":
      return `Pasaron 60 días. Avísale a ${who} que tiene 24 horas para retirarlo o el equipo se recicla.`;
    case "AUTO_RECYCLE":
      return `Se cumplió el plazo del aviso final. Si ${who} no lo retiró, puedes reciclar el equipo.`;
  }
}

const stateText = (r: ReminderItem) =>
  r.state === "DONE" ? `Atendido ${dateTime(r.handledAt!)}` : r.state === "CANCELLED" ? `Descartado ${dateTime(r.cancelledAt!)}` : r.state === "DUE" ? `Venció ${dateTime(r.dueAt)}` : `Programado para ${dateTime(r.dueAt)}`;

export default function RecordatoriosPage() {
  const [view, setView] = useState<ReminderView>("due");
  const { data, error, loading, reload } = useApi<RemindersResponse>(`/reminders?view=${view}`);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [snoozing, setSnoozing] = useState<string | null>(null);

  async function act(id: string, action: "complete" | "snooze" | "dismiss", body?: unknown) {
    setBusy(id);
    setActionError(null);
    try {
      await api(`/reminders/${id}/${action}`, { method: "POST", body: JSON.stringify(body ?? {}) });
      setConfirm(null);
      setSnoozing(null);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "No se pudo completar la acción");
    } finally {
      setBusy(null);
    }
  }

  const current = VIEWS.find((v) => v.key === view)!;
  const items = data?.items ?? [];

  return (
    <>
      <header className="topbar">
        <h1>Recordatorios</h1>
        <p className="sub">Cotizaciones sin respuesta y equipos sin retirar</p>
      </header>

      <div className="stack">
        <div className="chips" role="group" aria-label="Ver recordatorios">
          {VIEWS.map((v) => (
            <button key={v.key} className="chip" aria-pressed={view === v.key} onClick={() => setView(v.key)}>
              {v.label}
              {data && v.key !== "history" && <span className="count">{data.counts[v.key]}</span>}
            </button>
          ))}
        </div>

        {view !== "history" && (
          <p className="muted" style={{ fontSize: "0.82rem" }}>
            Mientras WhatsApp no esté conectado, estos avisos los haces tú: contacta al cliente y márcalo como atendido.
          </p>
        )}

        {error && <ErrorBox message={error} onRetry={reload} />}
        {actionError && <div className="error" role="alert">{actionError}</div>}
        {loading && !data && <Spinner />}
        {data && items.length === 0 && <p className="empty">{current.empty}</p>}

        {items.length > 0 && (
          <section className="card">
            {items.map((r) => {
              const pending = r.state === "DUE" || r.state === "UPCOMING";
              const recycle = r.kind === "AUTO_RECYCLE";
              return (
                <article key={r.id} className="rem">
                  <div className="head2">
                    <Link href={`/equipos/${r.order.id}`} className="row" style={{ gap: 10 }}>
                      <Tape code={r.order.code} />
                      <span>{device(r.order)}</span>
                    </Link>
                    <span className={`state${r.state === "DUE" ? " late" : ""}`}>{stateText(r)}</span>
                  </div>
                  <div>
                    <div className="title">{TITLE[r.kind]}</div>
                    <div className="muted" style={{ fontSize: "0.88rem" }}>
                      {r.customer.fullName} · {phoneLabel(r.customer.phone)}
                    </div>
                    {pending && <p style={{ margin: "6px 0 0", fontSize: "0.9rem" }}>{hint(r)}</p>}
                  </div>

                  {pending && (
                    <div className="acts">
                      {r.state === "DUE" && !recycle && (
                        <>
                          <a className="btn small" href={waLink(r.customer.phone)} target="_blank" rel="noreferrer">
                            <MessageCircle size={14} aria-hidden /> WhatsApp
                          </a>
                          <a className="btn small ghost" href={`tel:${r.customer.phone}`}>
                            <Phone size={14} aria-hidden /> Llamar
                          </a>
                        </>
                      )}
                      {r.state === "DUE" &&
                        (recycle ? (
                          confirm === r.id ? (
                            <>
                              <button className="btn small danger" disabled={busy === r.id} onClick={() => act(r.id, "complete")}>Sí, reciclar</button>
                              <button className="btn small ghost" onClick={() => setConfirm(null)}>No</button>
                            </>
                          ) : (
                            <button className="btn small accent" onClick={() => setConfirm(r.id)}>Reciclar equipo</button>
                          )
                        ) : (
                          <button className="btn small accent" disabled={busy === r.id} onClick={() => act(r.id, "complete")}>Ya lo atendí</button>
                        ))}
                      {snoozing === r.id ? (
                        <>
                          {[1, 3, 7].map((d) => (
                            <button key={d} className="btn small ghost" disabled={busy === r.id} onClick={() => act(r.id, "snooze", { days: d })}>
                              {d === 1 ? "1 día" : `${d} días`}
                            </button>
                          ))}
                          <button className="btn small ghost" onClick={() => setSnoozing(null)}>Cancelar</button>
                        </>
                      ) : (
                        <button className="btn small ghost" onClick={() => setSnoozing(r.id)}>Posponer</button>
                      )}
                      <button className="btn small ghost" disabled={busy === r.id} onClick={() => act(r.id, "dismiss")}>Descartar</button>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </div>
    </>
  );
}
