"use client";
import { Camera, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIsOwner } from "@/lib/me";

const TABS = [
  { href: "/almacen", label: "Vender" },
  { href: "/almacen/productos", label: "Productos" },
  { href: "/almacen/ventas", label: "Ventas" },
  { href: "/almacen/cierre", label: "Cierre", ownerOnly: true }, // la ganancia: solo el dueño (#30)
];

/** Pestañas del Almacén. Es una sección aparte de las reparaciones, con sus propias cuentas. */
export function StoreNav() {
  const pathname = usePathname();
  const owner = useIsOwner();
  const tabs = TABS.filter((t) => !t.ownerOnly || owner);
  const active = (href: string) => (href === "/almacen" ? pathname === "/almacen" : pathname.startsWith(href));
  return (
    <nav className="seg" aria-label="Almacén" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={active(t.href) ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Cantidad en bodega; «Agotado» o «Stock bajo» siempre con texto, no solo color. */
export function StockBadge({ stock, low }: { stock: number; low: boolean }) {
  if (stock === 0) return <span className="stock out">Agotado</span>;
  return <span className={`stock${low ? " low" : ""}`}>{low ? `Quedan ${stock}` : `${stock} en bodega`}</span>;
}

/** Barra de cuánto queda: llena con el triple del mínimo; verde, amarilla (por reponer) o roja (agotado). El texto va al lado. */
export function StockBar({ stock, min, low }: { stock: number; min: number; low: boolean }) {
  const tone = stock === 0 ? "out" : low ? "low" : "ok";
  const pct = Math.min(100, Math.round((stock / Math.max(min * 3, 10)) * 100));
  return (
    <div className="stockbar">
      <span className={`bar ${tone}`} aria-hidden>
        <i style={{ width: `${pct}%` }} />
      </span>
      <StockBadge stock={stock} low={low} />
    </div>
  );
}

/**
 * Hoja que sube desde abajo en el celular (y ventana centrada en pantallas grandes). Esc o tocar afuera la cierra.
 * Va en <body>, encima de la barra de pestañas, no dentro de la página que se desplaza.
 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>("[autofocus], input, button:not([aria-label='Cerrar'])");
    (first ?? box.current)?.focus();
    // Esc cierra; Tab no se sale de la hoja hacia la página que quedó detrás.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close.current();
      if (e.key !== "Tab" || !box.current) return;
      const items = Array.from(box.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled]), select, textarea"));
      if (!items.length) return;
      const edge = e.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge || !box.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? items[items.length - 1] : items[0]).focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, []);
  return createPortal(
    <div className="sheet-bg" onClick={onClose}>
      <div ref={box} className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <h2 id="sheet-title">{title}</h2>
          <button type="button" className="btn small ghost icon-n" aria-label="Cerrar" onClick={onClose}>
            <X size={16} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// ---------- Escanear con la cámara ----------
// El lector USB o Bluetooth del mostrador escribe el código como un teclado y no necesita nada de esto.
// La cámara es para vender o registrar desde el celular, con la API BarcodeDetector del navegador (Chrome en Android).

interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

const noSubscribe = () => () => undefined;
/** ¿Este navegador sabe leer códigos con la cámara? (falso en el servidor y en navegadores sin la API). */
export function useCameraScan(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia,
    () => false,
  );
}

export function CameraButton({ onCode, label = "Escanear con la cámara", className = "btn ghost" }: { onCode: (code: string) => void; label?: string; className?: string }) {
  const can = useCameraScan();
  const [open, setOpen] = useState(false);
  if (!can) return null;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label={label} title={label}>
        <Camera size={18} aria-hidden />
      </button>
      {open && (
        <CameraScanner
          onCode={(c) => {
            setOpen(false);
            onCode(c);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function CameraScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  // Las funciones del padre se leen por referencia: así la cámara no se reinicia cada vez que el padre se vuelve a pintar.
  const done = useRef(onCode);
  const close = useRef(onClose);
  useEffect(() => {
    done.current = onCode;
    close.current = onClose;
  }, [onCode, onClose]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let alive = true;
    const Detector = (window as unknown as { BarcodeDetector: BarcodeDetectorCtor }).BarcodeDetector;
    void (async () => {
      try {
        const detector = new Detector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39"] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (!alive || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = async () => {
          if (!alive || !video.current) return;
          const found = await detector.detect(video.current).catch(() => []);
          const code = found[0]?.rawValue?.trim();
          if (code) return done.current(code);
          timer = setTimeout(() => void tick(), 200);
        };
        void tick();
      } catch {
        if (alive) setError("No se pudo abrir la cámara. Revisa que el navegador tenga permiso para usarla.");
      }
    })();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", esc);
    return () => {
      alive = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      window.removeEventListener("keydown", esc);
    };
  }, []);

  return (
    <div className="scanner" role="dialog" aria-modal="true" aria-label="Escanear código de barras">
      <div className="scanner-box">
        <div className="row between">
          <b>Apunta al código de barras</b>
          <button type="button" className="btn small ghost icon" onClick={onClose} aria-label="Cerrar la cámara" autoFocus>
            <X size={18} aria-hidden />
          </button>
        </div>
        {error ? <div className="error" role="alert">{error}</div> : <video ref={video} muted playsInline aria-label="Vista de la cámara" />}
      </div>
    </div>
  );
}
