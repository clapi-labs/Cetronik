"use client";
import { useEffect, useRef, useState } from "react";
import { Download, FileText, LoaderCircle, MapPin, TriangleAlert, X } from "lucide-react";
import type { ChatMessage } from "@/lib/types";

const fileUrl = (id: string, query = "") => `/api/messages/files/${id}${query}`;
const sizeLabel = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`);

/** Foto de un mensaje: la miniatura en el globo y, al tocarla, la foto completa. */
function Photo({ id, from, whole }: { id: string; from: string; whole: boolean }) {
  const [open, setOpen] = useState(false);
  const thumb = useRef<HTMLButtonElement>(null);
  const viewer = useRef<HTMLDivElement>(null);

  // El foco entra al visor, se queda dentro y vuelve a la miniatura al cerrar; la página de atrás no se desplaza.
  useEffect(() => {
    if (!open) return;
    const back = thumb.current;
    const scroll = document.body.style.overflow;
    const items = () => Array.from(viewer.current?.querySelectorAll<HTMLElement>("a, button") ?? []);
    document.body.style.overflow = "hidden";
    items().at(-1)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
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
      document.body.style.overflow = scroll;
      back?.focus();
    };
  }, [open]);

  return (
    <>
      <button ref={thumb} className={`chat-photo${whole ? " whole" : ""}`} onClick={() => setOpen(true)} aria-label={`Ver la foto que mandó ${from}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- la foto sale de la API con la sesión; el optimizador de Next no puede pedirla */}
        <img src={fileUrl(id, "?size=thumb")} alt="" loading="lazy" decoding="async" />
      </button>
      {open && (
        <div ref={viewer} className="lightbox" role="dialog" aria-modal="true" aria-label={`Foto que mandó ${from}`} onClick={() => setOpen(false)}>
          <div className="lightbox-bar">
            <a className="btn small ghost" href={fileUrl(id, "?download=1")} download onClick={(e) => e.stopPropagation()}><Download size={16} aria-hidden /> Descargar</a>
            <button className="btn small ghost" aria-label="Cerrar"><X size={16} aria-hidden /></button>
          </div>
          <div className="lightbox-stage">
            {/* eslint-disable-next-line @next/next/no-img-element -- ver arriba */}
            <img src={fileUrl(id)} alt={`Foto que mandó ${from}`} />
          </div>
        </div>
      )}
    </>
  );
}

function FileRow({ m, note }: { m: ChatMessage; note?: string }) {
  return (
    <a className="chat-file" href={fileUrl(m.media!.id, "?download=1")} download>
      <FileText size={26} aria-hidden />
      <span>
        <b>{m.fileName ?? "Archivo"}</b>
        <small>{note ?? sizeLabel(m.media!.sizeBytes)}</small>
      </span>
      <Download size={18} aria-hidden />
    </a>
  );
}

/** Una ubicación, como la ve el cliente en WhatsApp: el mapa con el pin y, debajo, el nombre y la dirección. Abre Google Maps. */
function PlaceCard({ place }: { place: NonNullable<ChatMessage["location"]> }) {
  return (
    <a className="chat-place" href={`https://www.google.com/maps?q=${place.latitude},${place.longitude}`} target="_blank" rel="noopener noreferrer" aria-label={`Ver ${place.name} en Google Maps`}>
      <span className="chat-place-map" aria-hidden>
        <MapPin size={34} strokeWidth={2.2} />
      </span>
      <span className="chat-place-text">
        <b>{place.name}</b>
        <small>{place.address}</small>
      </span>
    </a>
  );
}

/** Lo que trae un mensaje además del texto. Lo que el portal no puede abrir se ofrece para descargar. */
export function ChatMedia({ m, from }: { m: ChatMessage; from: string }) {
  const [unplayable, setUnplayable] = useState(false);
  if (!m.kind) return null;
  if (m.kind === "location") return m.location ? <PlaceCard place={m.location} /> : null;
  if (!m.media) {
    return m.mediaFailed ? (
      <p className="chat-missing"><TriangleAlert size={16} aria-hidden /> No se pudo descargar de WhatsApp. Pídele que lo mande otra vez.</p>
    ) : (
      <p className="chat-missing"><LoaderCircle size={16} className="spin" aria-hidden /> Descargando…</p>
    );
  }
  const { id, mimeType } = m.media;
  if (mimeType.startsWith("image/")) {
    // El aviso de recibido junta varias fotos en una: recortarla escondería alguna.
    if (m.kind !== "sticker") return <Photo id={id} from={from} whole={m.role === "BOT"} />;
    // eslint-disable-next-line @next/next/no-img-element -- ver arriba
    return <img className="chat-sticker" src={fileUrl(id)} alt={`Sticker que mandó ${from}`} loading="lazy" />;
  }
  if (unplayable) return <FileRow m={m} note="Este equipo no lo puede reproducir. Toca para descargarlo." />;
  if (mimeType.startsWith("video/")) return <video className="chat-video" src={fileUrl(id)} controls playsInline preload="metadata" onError={() => setUnplayable(true)} aria-label={`Video que mandó ${from}`} />;
  if (mimeType.startsWith("audio/")) return <audio className="chat-audio" src={fileUrl(id)} controls preload="metadata" onError={() => setUnplayable(true)} aria-label={`Audio que mandó ${from}`} />;
  return <FileRow m={m} />;
}
