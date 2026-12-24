"use client";
import { Ban, Bot, Check, CheckCheck, ChevronDown, Clock, Copy, Download, Hand, Headset, Reply, TriangleAlert } from "lucide-react";
import { Fragment, useEffect, useRef, type ReactNode } from "react";
import type { ChatMessage } from "@/lib/types";
import { ChatMedia } from "./ChatMedia";

const TZ = "America/Bogota";
const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const messageTime = (iso: string) => new Date(iso).toLocaleTimeString("es-CO", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

/** Qué pasó con el mensaje: el color orienta, pero siempre va con texto o con su etiqueta. */
function StatusMark({ m }: { m: ChatMessage }) {
  if (m.role === "CUSTOMER") return <span className="meta">{messageTime(m.createdAt)}</span>;
  if (m.status === "HELD") return <span className="meta wait"><Hand size={11} /> Retenido: recordatorios en pausa</span>;
  if (m.status === "CANCELLED") return <span className="meta wait"><Ban size={11} /> No se envió: ya no aplicaba</span>;
  if (m.status === "FAILED") return <span className="meta wait"><TriangleAlert size={11} /> No se pudo enviar</span>;
  if (m.status === "QUEUED") {
    const later = new Date(m.scheduledAt).getTime() - Date.now() > 60_000;
    const when = later ? `${new Date(m.scheduledAt).toLocaleDateString("es-CO", { timeZone: TZ, weekday: "short" })} ${messageTime(m.scheduledAt)}` : null;
    // Recién escrito: como en WhatsApp, la hora con un reloj hasta que salen los chulos.
    if (!when) return <span className="meta">{messageTime(m.createdAt)} <Clock size={12} aria-label="Enviando" /></span>;
    return <span className="meta wait"><Clock size={11} /> Se enviará {when}</span>;
  }
  const label = m.status === "SENT" ? "Enviado" : m.status === "READ" ? "Leído" : "Entregado";
  return (
    <span className={`meta${m.status === "READ" ? " read" : ""}`}>
      {messageTime(m.createdAt)} {m.status === "SENT" ? <Check size={14} aria-label={label} /> : <CheckCheck size={14} aria-label={label} />}
    </span>
  );
}

/** El texto como lo muestra WhatsApp: *negrita*, ~tachado~ y enlaces que se pueden tocar. */
function WhatsAppText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(https?:\/\/[^\s]+|\*[^*\n]+\*|~[^~\n]+~)/g).map((part, i) => {
        if (/^https?:\/\//.test(part)) {
          const url = part.replace(/[.,;:!?)\]]+$/, "");
          return <Fragment key={i}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a>{part.slice(url.length)}</Fragment>;
        }
        if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) return <strong key={i}>{part.slice(1, -1)}</strong>;
        if (part.length > 2 && part.startsWith("~") && part.endsWith("~")) return <s key={i}>{part.slice(1, -1)}</s>;
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}

export function Bubble({ m, from, onMenu }: { m: ChatMessage; from: string; onMenu: () => void }) {
  const mine = m.role !== "CUSTOMER";
  const reactions = [m.reactionIn, m.reactionOut].filter(Boolean).join(" ");
  return (
    <div className={`row-msg${mine ? " mine" : ""}${reactions ? " reacted" : ""}`} id={`m-${m.id}`}>
      {/* En el celular el menú también se abre dejando el dedo sobre el mensaje, como en WhatsApp. */}
      <div
        className="bubble"
        onContextMenu={(e) => {
          if ((e.nativeEvent as PointerEvent).pointerType !== "touch") return;
          e.preventDefault();
          onMenu();
        }}
      >
        <button className="msg-menu" onClick={onMenu} aria-label="Opciones del mensaje"><ChevronDown size={16} aria-hidden /></button>
        {mine && (
          <p className={`who${m.role === "AGENT" ? " agent" : ""}`}>
            {m.role === "BOT" ? <Bot size={12} /> : <Headset size={12} />}
            {m.role === "BOT" ? "Automático" : m.by ? `Taller · ${m.by}` : "Taller"}
          </p>
        )}
        {m.orderCode && <span className="ord">Equipo {m.orderCode}</span>}
        {m.replyTo && (
          <button className="quote" onClick={() => document.getElementById(`m-${m.replyTo!.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}>
            <b>{m.replyTo.role === "CUSTOMER" ? from : "Taller"}</b>
            <span>{m.replyTo.text}</span>
          </button>
        )}
        <ChatMedia m={m} from={mine ? "el taller" : from} />
        {/* En una ubicación, el nombre y la dirección ya van en la tarjeta. */}
        {m.text && !m.location && <div><WhatsAppText text={m.text} /></div>}
        <StatusMark m={m} />
        {reactions && <span className="reactions">{reactions}</span>}
      </div>
    </div>
  );
}

/** Panel de opciones: sale desde abajo en el celular y al centro en pantallas grandes. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const items = () => Array.from(panel.current?.querySelectorAll<HTMLElement>("button, a") ?? []);
    items()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      else if (e.key === "Tab") {
        e.preventDefault();
        const all = items();
        const next = all.indexOf(document.activeElement as HTMLElement) + (e.shiftKey ? -1 : 1);
        all[(next + all.length) % all.length]?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, []);
  return (
    <div className="sheet-back" onClick={onClose}>
      <div ref={panel} className="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        {children}
        <button className="cancel" onClick={onClose}>Cancelar</button>
      </div>
    </div>
  );
}

export function MessageMenu({ m, onClose, onReply, onReact, onCopied }: { m: ChatMessage; onClose: () => void; onReply?: () => void; onReact: (emoji: string) => void; onCopied: () => void }) {
  return (
    <Sheet label="Opciones del mensaje" onClose={onClose}>
      {m.canReact && (
        <div className="react-row">
          {REACTIONS.map((e) => (
            // Tocar la que ya está puesta la quita, como en WhatsApp.
            <button key={e} className={m.reactionOut === e ? "on" : ""} aria-pressed={m.reactionOut === e} onClick={() => onReact(m.reactionOut === e ? "" : e)} aria-label={`Reaccionar con ${e}`}>{e}</button>
          ))}
        </div>
      )}
      {onReply && <button onClick={onReply}><Reply size={20} aria-hidden /> Responder</button>}
      {m.text && (
        <button onClick={() => void navigator.clipboard?.writeText(m.text).then(onCopied, onClose)}><Copy size={20} aria-hidden /> Copiar texto</button>
      )}
      {m.media && <a href={`/api/messages/files/${m.media.id}?download=1`} download onClick={onClose}><Download size={20} aria-hidden /> Descargar</a>}
    </Sheet>
  );
}
