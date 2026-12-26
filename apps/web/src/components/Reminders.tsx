"use client";
import { CheckCheck, ChevronDown, CirclePause, Clock, Ellipsis, MessageSquare, Phone, Recycle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { dateTime, todayBogota } from "@/lib/format";
import type { ReminderItem, ReminderKind, ReminderNeed } from "@/lib/types";
import { Tape } from "@/components/ui";
import { SendButton, WaText } from "@/components/SendWhatsApp";
import { useManualWhatsApp } from "@/lib/me";

/**
 * Un recordatorio. El sistema los prepara solo; aquí se actúa sobre lo que necesita a una persona (enviarlo en modo
 * manual, confirmar el reciclaje, un aviso retenido o uno que no se pudo entregar) y, en el menú ⋯, posponer o no enviar.
 * Lo usan la pestaña Recordatorios y el detalle del equipo (`compact`).
 */

export const KIND: Record<ReminderKind, { label: string; cls: string }> = {
  QUOTE_DAILY: { label: "Cotización sin respuesta", cls: "b-quote" },
  PICKUP_DAILY: { label: "Listo para recoger", cls: "b-pickup" },
  PICKUP_30D: { label: "Retiro · 30 días", cls: "b-pickup" },
  PICKUP_FINAL_60D: { label: "Último aviso · 60 días", cls: "b-return" },
  AUTO_RECYCLE: { label: "Reciclaje", cls: "b-closed" },
};

const NEED: Record<ReminderNeed, { title: string; why: string }> = {
  HELD: { title: "Aviso retenido", why: "Alguien está atendiendo este chat. El aviso sale cuando toques «Reanudar» en el chat." },
  FAILED: { title: "No se pudo enviar", why: "WhatsApp no pudo entregar el mensaje. Llama al cliente." },
  RECYCLE: { title: "Confirmar reciclaje", why: "Pasaron 24 horas desde el último aviso y no lo han retirado." },
};

const MSG_STATUS: Record<string, string> = { QUEUED: "en cola", HELD: "retenido", SENT: "enviado", DELIVERED: "entregado", READ: "leído", FAILED: "no se pudo enviar", CANCELLED: "no se envió" };

const bogotaDay = (iso: string) => new Date(new Date(iso).getTime() - 5 * 3_600_000).toISOString().slice(0, 10);
const timeOnly = (iso: string) => new Date(iso).toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "numeric", minute: "2-digit" });

/** «hoy 2:00 p. m.», «mañana 9:30 a. m.» o la fecha completa. */
export function whenLabel(iso: string): string {
  const today = todayBogota();
  const day = bogotaDay(iso);
  if (day === today) return `hoy ${timeOnly(iso)}`;
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  if (day === tomorrow) return `mañana ${timeOnly(iso)}`;
  return dateTime(iso);
}

/** En qué grupo de la lista va un recordatorio programado. */
export function dayGroup(iso: string): "Hoy" | "Mañana" | "Esta semana" | "Más adelante" {
  const today = Date.parse(`${todayBogota()}T00:00:00Z`);
  const diff = Math.round((Date.parse(`${bogotaDay(iso)}T00:00:00Z`) - today) / 86_400_000);
  return diff <= 0 ? "Hoy" : diff === 1 ? "Mañana" : diff < 7 ? "Esta semana" : "Más adelante";
}

function statusLine(r: ReminderItem, toSend: boolean): { text: string; tone?: "warn" | "ok" } {
  if (toSend) return { text: "Listo para enviar", tone: "warn" };
  if (r.state === "NEEDS") {
    if (r.need === "RECYCLE") return { text: `Venció ${whenLabel(r.dueAt)}`, tone: "warn" };
    if (r.need === "HELD") return { text: `Retenido desde ${whenLabel(r.sentAt!)}`, tone: "warn" };
    return { text: `Falló ${whenLabel(r.sentAt!)}`, tone: "warn" };
  }
  if (r.state === "SCHEDULED") return { text: new Date(r.dueAt) <= new Date() ? "Sale en el próximo horario de atención" : `Sale ${whenLabel(r.dueAt)}` };
  if (r.state === "CANCELLED") return { text: `No se envió · ${whenLabel(r.cancelledAt!)}` };
  if (r.kind === "AUTO_RECYCLE") return { text: `Reciclado ${whenLabel(r.sentAt!)}`, tone: "ok" };
  const st = r.message ? (MSG_STATUS[r.message.status] ?? r.message.status) : "enviado";
  if (r.message?.status === "CANCELLED") return { text: `No se envió · ${whenLabel(r.sentAt!)}` };
  if (r.resolvedAt) return { text: `Resuelto a mano ${whenLabel(r.resolvedAt)}`, tone: "ok" };
  return { text: `Enviado ${whenLabel(r.sentAt!)} · ${st}`, tone: r.message?.status === "QUEUED" ? undefined : "ok" };
}

export function ReminderCard({ r, onChanged, compact = false }: { r: ReminderItem; onChanged: () => void | Promise<void>; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const more = useRef<HTMLDivElement>(null);

  // El menú ⋯ se cierra con Esc o al tocar afuera, como los demás menús del portal.
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => !more.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [menu]);

  async function act(action: "complete" | "snooze" | "dismiss" | "resolve", body?: unknown) {
    setBusy(true);
    setError(null);
    setMenu(false);
    try {
      await api(`/reminders/${r.id}/${action}`, { method: "POST", body: JSON.stringify(body ?? {}) });
      setConfirm(false);
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la acción");
    } finally {
      setBusy(false);
    }
  }

  const manual = useManualWhatsApp();
  /** En modo manual el aviso ya está preparado y falta que alguien lo mande. */
  const toSend = manual && (r.message?.status === "QUEUED" || r.message?.status === "HELD");
  const need = r.need && !(toSend && r.need === "HELD") ? NEED[r.need] : null;
  const pending = r.state === "SCHEDULED" || r.need === "RECYCLE";
  const line = statusLine(r, toSend);
  const device = [r.order.deviceType, r.order.brand].filter(Boolean).join(" ");

  return (
    <article className={`card rmd${need ? " needs" : ""}${compact ? " compact" : ""}`}>
      <div className="head2">
        {compact ? (
          <div className="who"><div className="title">{KIND[r.kind].label}</div></div>
        ) : (
          <Link href={`/equipos/${r.order.id}`} className="head2 who-link">
            <Tape code={r.order.code} />
            <span className="who">
              <span className="title">{device}</span>
              <span className="meta">{r.customer.fullName}</span>
            </span>
          </Link>
        )}
        {pending && (
          <div ref={more} className="rmd-more">
            <button className="btn small ghost icon-n" aria-label="Más opciones" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              <Ellipsis size={18} aria-hidden />
            </button>
            {menu && (
              <div className="menu" role="menu">
                <p>Posponer</p>
                {[1, 3, 7].map((d) => (
                  <button key={d} role="menuitem" disabled={busy} onClick={() => act("snooze", { days: d })}>{d === 1 ? "1 día" : `${d} días`}</button>
                ))}
                {r.kind !== "AUTO_RECYCLE" && <button role="menuitem" className="out" disabled={busy} onClick={() => act("dismiss")}>No enviar este aviso</button>}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="foot2">
        {!compact && <span className={`badge ${KIND[r.kind].cls}`}>{KIND[r.kind].label}</span>}
        {r.step && <span>{r.step.n} de {r.step.of}</span>}
        <span className={`nowrap${line.tone ? ` rmd-${line.tone}` : ""}`}>
          {line.tone === "warn" ? <TriangleAlert size={12} aria-hidden /> : line.tone === "ok" ? <CheckCheck size={13} aria-hidden /> : <Clock size={12} aria-hidden />} {line.text}
        </span>
      </div>

      {error && <div className="error" role="alert">{error}</div>}

      {toSend && !compact && r.message && r.text && (
        <div className="outbox-acts">
          <SendButton id={r.message.id} phone={r.customer.phone} text={r.text} onSent={onChanged} />
        </div>
      )}

      {need && (
        <div className="rmd-need">
          <div><b>{need.title}.</b> {need.why}</div>
          <div className="acts">
            {r.need === "HELD" && (
              <Link className="btn small" href={`/conversaciones?tel=${encodeURIComponent(r.customer.phone)}`}><MessageSquare size={14} aria-hidden /> Abrir chat</Link>
            )}
            {r.need === "FAILED" && (
              <>
                <a className="btn small" href={`tel:${r.customer.phone}`}><Phone size={14} aria-hidden /> Llamar</a>
                <button className="btn small ghost" disabled={busy} onClick={() => act("resolve")}>Ya lo llamé</button>
              </>
            )}
            {r.need === "RECYCLE" &&
              (confirm ? (
                <>
                  <button className="btn small danger" disabled={busy} onClick={() => act("complete")}>Sí, reciclar</button>
                  <button className="btn small ghost" onClick={() => setConfirm(false)}>No</button>
                </>
              ) : (
                <>
                  <button className="btn small danger" onClick={() => setConfirm(true)}><Recycle size={14} aria-hidden /> Reciclar</button>
                  <button className="btn small ghost" disabled={busy} onClick={() => act("snooze", { days: 7 })}>Darle 7 días más</button>
                </>
              ))}
          </div>
        </div>
      )}

      {r.text && (
        <>
          <button className="rmd-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? "Ocultar mensaje" : "Ver mensaje"} <ChevronDown size={14} aria-hidden style={{ transform: open ? "rotate(180deg)" : undefined }} />
          </button>
          {open && (
            <div className="rmd-chat">
              <div className="row-msg mine">
                <div className="bubble">
                  <WaText text={r.text} />
                  <div className="meta">
                    {toSend ? "por enviar" : r.need === "HELD" ? (<><CirclePause size={11} aria-hidden /> retenido</>) : r.sentAt ? (<>{whenLabel(r.sentAt)} <CheckCheck size={12} aria-hidden /></>) : r.state === "CANCELLED" ? "no se envió" : "se enviará"}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </article>
  );
}
