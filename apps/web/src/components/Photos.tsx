"use client";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, ChevronLeft, ChevronRight, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import type { OrderPhoto } from "@/lib/types";

const MAX_SIDE = 1600;
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

export const photoSrc = (id: string) => `/api/photos/${id}`;

/** Reduce la foto del celular (varios MB) a un JPEG de máx. 1600 px antes de subirla; si el navegador no la puede leer, se sube tal cual si es válida. */
async function prepare(file: File): Promise<string> {
  let blob: Blob | null = null;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
  } catch {
    blob = null;
  }
  if (!blob) {
    if (!ACCEPTED.includes(file.type) || file.size > MAX_BYTES) throw new Error(`«${file.name}»: no se pudo leer. Usa una foto JPG, PNG o WebP.`);
    blob = file;
  }
  if (blob.size > MAX_BYTES) throw new Error(`«${file.name}» pesa demasiado (máximo 5 MB).`);
  return new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => (typeof r.result === "string" ? ok(r.result) : fail(new Error(`«${file.name}»: no se pudo leer.`)));
    r.onerror = () => fail(new Error(`«${file.name}»: no se pudo leer.`));
    r.readAsDataURL(blob);
  });
}

export function Photos({ orderId, photos, onChange }: { orderId: string; photos: OrderPhoto[]; onChange: () => Promise<void> | void }) {
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const close = useCallback(() => {
    setOpen(null);
    setConfirmDelete(false);
  }, []);
  const move = useCallback(
    (d: number) => {
      setConfirmDelete(false);
      setOpen((i) => (i === null || photos.length === 0 ? i : (i + d + photos.length) % photos.length));
    },
    [photos.length],
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") move(-1);
      else if (e.key === "ArrowRight") move(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close, move]);

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    setError(null);
    const problems: string[] = [];
    for (const f of files) {
      try {
        await api(`/orders/${orderId}/photos`, { method: "POST", body: JSON.stringify({ imageBase64: await prepare(f) }) });
      } catch (err) {
        problems.push(err instanceof Error ? err.message : "No se pudo subir la foto");
      }
    }
    await onChange();
    setBusy(false);
    if (problems.length) setError(problems.join(" · "));
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/photos/${id}`, { method: "DELETE" });
      close();
      await onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo borrar la foto");
    } finally {
      setBusy(false);
    }
  }

  const current = open !== null ? photos[open] : undefined;

  return (
    <section className="card">
      <div className="row between">
        <h2>Fotos{photos.length ? ` (${photos.length})` : ""}</h2>
        <button className="btn small ghost" disabled={busy} onClick={() => input.current?.click()}>
          <Camera size={14} aria-hidden /> {busy ? "Subiendo…" : "Agregar"}
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/*" multiple hidden onChange={upload} aria-label="Elegir fotos del equipo" />
      </div>
      {error && <p className="error" role="alert" style={{ marginBottom: 8 }}>{error}</p>}
      {photos.length === 0 ? (
        <p className="muted" style={{ fontSize: "0.9rem" }}>Sin fotos. Daniel las envía por Telegram con el código en el pie de foto (ej. A-11), o súbelas aquí.</p>
      ) : (
        <div className="photo-grid">
          {photos.map((p, i) => (
            <button key={p.id} className="photo-thumb" onClick={() => setOpen(i)} aria-label={`Ver foto ${i + 1} de ${photos.length}${p.caption ? `: ${p.caption}` : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- la foto sale de la API con la sesión; el optimizador de Next no puede pedirla */}
              <img src={photoSrc(p.id)} alt={p.caption ?? `Foto ${i + 1} del equipo`} loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}

      {current && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Foto del equipo" onClick={close}>
          <div className="lightbox-bar" onClick={(e) => e.stopPropagation()}>
            <span className="num">{(open ?? 0) + 1} / {photos.length}</span>
            <button className="btn small ghost" onClick={close} aria-label="Cerrar"><X size={16} aria-hidden /></button>
          </div>
          <div className="lightbox-stage" onClick={(e) => e.stopPropagation()}>
            {photos.length > 1 && <button className="lightbox-nav" onClick={() => move(-1)} aria-label="Foto anterior"><ChevronLeft aria-hidden /></button>}
            {/* eslint-disable-next-line @next/next/no-img-element -- ver arriba */}
            <img src={photoSrc(current.id)} alt={current.caption ?? "Foto del equipo"} />
            {photos.length > 1 && <button className="lightbox-nav" onClick={() => move(1)} aria-label="Foto siguiente"><ChevronRight aria-hidden /></button>}
          </div>
          <div className="lightbox-foot" onClick={(e) => e.stopPropagation()}>
            <div>
              {current.caption && <p>{current.caption}</p>}
              <p className="muted">{dateTime(current.createdAt)} · {current.source === "TELEGRAM" ? "Enviada por Telegram" : "Subida desde el portal"}</p>
            </div>
            {confirmDelete ? (
              <div className="row" style={{ gap: 8 }}>
                <button className="btn small danger" disabled={busy} onClick={() => remove(current.id)}>Sí, borrar</button>
                <button className="btn small ghost" onClick={() => setConfirmDelete(false)}>No</button>
              </div>
            ) : (
              <button className="btn small ghost" onClick={() => setConfirmDelete(true)}><Trash2 size={14} aria-hidden /> Borrar</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
