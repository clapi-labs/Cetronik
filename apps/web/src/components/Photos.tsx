"use client";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, ChevronLeft, ChevronRight, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import type { OrderPhoto } from "@/lib/types";

/** Igual que el tope de la API (`MAX_PHOTOS_PER_ORDER`). */
export const MAX_PHOTOS = 3;
const MAX_SIDE = 1600;
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

/** La foto completa, o su miniatura (`thumb`) para listas y cuadrículas: pesa unos pocos KB en vez de varios MB. */
export const photoSrc = (id: string, thumb = false) => `/api/photos/${id}${thumb ? "?size=thumb" : ""}`;

/** Reduce la foto del celular (varios MB) a un JPEG de máx. 1600 px antes de subirla; si el navegador no la puede leer, se sube tal cual si es válida. */
export async function preparePhoto(file: File): Promise<string> {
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
  const dialog = useRef<HTMLDivElement>(null);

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

  const isOpen = open !== null;
  // Accesibilidad del visor: el foco entra al visor, se queda dentro (Tab) y vuelve a la miniatura al cerrar;
  // la página de atrás no se desplaza mientras está abierto.
  useEffect(() => {
    if (!isOpen) return;
    const before = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLElement>("button")?.focus();
    return () => {
      document.body.style.overflow = scroll;
      before?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") move(-1);
      else if (e.key === "ArrowRight") move(1);
      else if (e.key === "Tab") {
        const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? []);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close, move]);

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    setError(null);
    const problems: string[] = [];
    for (const f of files) {
      try {
        await api(`/orders/${orderId}/photos`, { method: "POST", body: JSON.stringify({ imageBase64: await preparePhoto(f) }) });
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
        <p className="muted" style={{ fontSize: "0.9rem" }}>Sin fotos. Toca «Agregar» para tomar o elegir hasta 3.</p>
      ) : (
        <div className="photo-grid">
          {photos.map((p, i) => (
            <button key={p.id} className="photo-thumb" onClick={() => setOpen(i)} aria-label={`Ver foto ${i + 1} de ${photos.length}${p.caption ? `: ${p.caption}` : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- la foto sale de la API con la sesión; el optimizador de Next no puede pedirla */}
              <img src={photoSrc(p.id, true)} alt={p.caption ?? `Foto ${i + 1} del equipo`} loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}

      {current && (
        <div ref={dialog} className="lightbox" role="dialog" aria-modal="true" aria-label="Foto del equipo" onClick={close}>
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
