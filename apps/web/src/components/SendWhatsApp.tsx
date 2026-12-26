"use client";
import { Image as ImageIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { phoneLabel, waLink } from "@/lib/format";
import type { OutboxItem } from "@/lib/types";
import { Tape } from "@/components/ui";
import { WhatsAppIcon } from "@/components/WhatsApp";

/**
 * Abre el chat del cliente en el WhatsApp del negocio con el texto ya escrito. Es un enlace de verdad (no una ventana
 * abierta por código), así el celular no lo bloquea. Al tocarlo se da por enviado; se puede devolver a la lista.
 */
export function SendButton({ id, phone, text, onSent, label = "Enviar por WhatsApp" }: { id: string; phone: string; text: string; onSent: () => void | Promise<void>; label?: string }) {
  const [error, setError] = useState<string | null>(null);
  async function mark() {
    setError(null);
    try {
      // `keepalive`: el aviso llega aunque el celular se vaya a WhatsApp en ese instante.
      await api(`/outbox/${id}/sent`, { method: "POST", body: "{}", keepalive: true });
      await onSent();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo marcar como enviado");
    }
  }
  return (
    <>
      <a className="btn wa" {...waLink(phone, text)} onClick={() => void mark()}>
        <WhatsAppIcon /> {label}
      </a>
      {error && <div className="error" role="alert">{error}</div>}
    </>
  );
}

/** El enlace solo lleva texto: la foto se comparte aparte, eligiendo el chat en WhatsApp. */
function SharePhoto({ id }: { id: string }) {
  const [file, setFile] = useState<File | null>(null);

  // Se baja antes de tocar: el celular solo deja compartir justo al momento del toque.
  useEffect(() => {
    let alive = true;
    fetch(`/api/messages/files/${id}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (!alive || !b) return;
        const f = new File([b], "equipo.jpg", { type: b.type || "image/jpeg" });
        if (navigator.canShare?.({ files: [f] })) setFile(f);
      })
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, [id]);

  return file ? (
    <button type="button" className="btn small ghost" onClick={() => void navigator.share({ files: [file] }).catch(() => null)}>
      <ImageIcon size={14} aria-hidden /> Compartir la foto
    </button>
  ) : (
    <a className="btn small ghost" href={`/api/messages/files/${id}?download=1`}>
      <ImageIcon size={14} aria-hidden /> Descargar la foto
    </a>
  );
}

/** El texto de WhatsApp con sus negritas (*así*). */
export function WaText({ text }: { text: string }) {
  return <>{text.split(/(\*[^*\n]+\*)/).map((p, k) => (p.startsWith("*") && p.endsWith("*") && p.length > 2 ? <strong key={k}>{p.slice(1, -1)}</strong> : p))}</>;
}

/** Un aviso por enviar. `compact` (ficha del equipo) no repite de quién es. */
export function OutboxCard({ m, onChanged, compact = false }: { m: OutboxItem; onChanged: () => void | Promise<void>; compact?: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function discard() {
    setBusy(true);
    setError(null);
    try {
      await api(`/outbox/${m.id}/discard`, { method: "POST", body: "{}" });
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo quitar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="card outbox">
      {!compact && (
        <Link href={m.order ? `/equipos/${m.order.id}` : "/"} className="head2 who-link">
          {m.order && <Tape code={m.order.code} />}
          <span className="who">
            <span className="title">{m.name ?? phoneLabel(m.phone)}</span>
            <span className="meta">{phoneLabel(m.phone)}</span>
          </span>
        </Link>
      )}
      <div className="rmd-chat">
        <div className="row-msg mine">
          <div className="bubble">
            <WaText text={m.text} />
          </div>
        </div>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="outbox-acts">
        <SendButton id={m.id} phone={m.phone} text={m.text} onSent={onChanged} />
        {m.photo && <SharePhoto id={m.id} />}
        {confirm ? (
          <span className="outbox-confirm">
            ¿No enviar este mensaje?
            <button type="button" className="btn small danger" disabled={busy} onClick={discard}>Sí, quitarlo</button>
            <button type="button" className="btn small ghost" onClick={() => setConfirm(false)}>No</button>
          </span>
        ) : (
          <button type="button" className="btn small ghost" onClick={() => setConfirm(true)}>No enviar</button>
        )}
      </div>
    </article>
  );
}
