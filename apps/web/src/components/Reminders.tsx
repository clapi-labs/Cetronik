"use client";
import { MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { dateTime, money, phoneLabel, waLink } from "@/lib/format";
import type { ReminderItem, ReminderKind } from "@/lib/types";
import { Tape } from "@/components/ui";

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

/** Un recordatorio con sus acciones (atender, posponer, descartar). Lo usan la pestaña Recordatorios y el detalle del equipo. */
export function ReminderRow({ r, onChanged, showOrder = true }: { r: ReminderItem; onChanged: () => void | Promise<void>; showOrder?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [snoozing, setSnoozing] = useState(false);

  async function act(action: "complete" | "snooze" | "dismiss", body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      await api(`/reminders/${r.id}/${action}`, { method: "POST", body: JSON.stringify(body ?? {}) });
      setConfirm(false);
      setSnoozing(false);
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la acción");
    } finally {
      setBusy(false);
    }
  }

  const pending = r.state === "DUE" || r.state === "UPCOMING";
  const recycle = r.kind === "AUTO_RECYCLE";
  return (
    <article className="rem">
      <div className="head2">
        {showOrder ? (
          <Link href={`/equipos/${r.order.id}`} className="row" style={{ gap: 10 }}>
            <Tape code={r.order.code} />
            <span>{device(r.order)}</span>
          </Link>
        ) : (
          <span className="title">{TITLE[r.kind]}</span>
        )}
        <span className={`state${r.state === "DUE" ? " late" : ""}`}>{stateText(r)}</span>
      </div>
      <div>
        {showOrder && <div className="title">{TITLE[r.kind]}</div>}
        {showOrder && (
          <div className="muted" style={{ fontSize: "0.88rem" }}>
            {r.customer.fullName} · {phoneLabel(r.customer.phone)}
          </div>
        )}
        {pending && <p style={{ margin: "6px 0 0", fontSize: "0.9rem" }}>{hint(r)}</p>}
      </div>

      {error && <div className="error" role="alert">{error}</div>}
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
              confirm ? (
                <>
                  <button className="btn small danger" disabled={busy} onClick={() => act("complete")}>Sí, reciclar</button>
                  <button className="btn small ghost" onClick={() => setConfirm(false)}>No</button>
                </>
              ) : (
                <button className="btn small accent" onClick={() => setConfirm(true)}>Reciclar equipo</button>
              )
            ) : (
              <button className="btn small accent" disabled={busy} onClick={() => act("complete")}>Ya lo atendí</button>
            ))}
          {snoozing ? (
            <>
              {[1, 3, 7].map((d) => (
                <button key={d} className="btn small ghost" disabled={busy} onClick={() => act("snooze", { days: d })}>
                  {d === 1 ? "1 día" : `${d} días`}
                </button>
              ))}
              <button className="btn small ghost" onClick={() => setSnoozing(false)}>Cancelar</button>
            </>
          ) : (
            <button className="btn small ghost" onClick={() => setSnoozing(true)}>Posponer</button>
          )}
          <button className="btn small ghost" disabled={busy} onClick={() => act("dismiss")}>Descartar</button>
        </div>
      )}
    </article>
  );
}
