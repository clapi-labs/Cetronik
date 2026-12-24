"use client";
import { BellRing, Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import { canPromptInstall, captureInstallPrompt, disablePush, enablePush, getPushStatus, isStandalone, loadPublicKey, onInstallChange, platform, promptInstall, registerServiceWorker, sendTestPush, syncPush, type PushStatus } from "@/lib/push";

/** Une el portal con el dispositivo, sin dibujar nada: service worker, oferta de instalar y toques en una notificación. */
export function AppBridge() {
  useEffect(() => {
    registerServiceWorker()?.catch(() => {});
    syncPush().catch(() => {});
    const release = captureInstallPrompt();
    if (!("serviceWorker" in navigator)) return release;
    const onMessage = (event: MessageEvent<{ type?: string; url?: unknown } | null>) => {
      if (event.data?.type !== "abrir" || typeof event.data.url !== "string") return;
      const target = new URL(event.data.url, window.location.origin);
      if (target.origin === window.location.origin) window.location.assign(target.href);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      release();
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, []);
  return null;
}

const HIDDEN_KEY = "aviso-app-oculto";

/**
 * Instalar la app y activar las notificaciones. En Cuenta se ve siempre; con `dismissible` es el recordatorio de la
 * pantalla principal, que desaparece cuando ya está todo listo o la persona lo cierra.
 */
export function AppSetup({ dismissible }: { dismissible?: boolean }) {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [installed, setInstalled] = useState(true);
  const [prompt, setPrompt] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setHidden(!!dismissible && !!localStorage.getItem(HIDDEN_KEY));
    setInstalled(isStandalone());
    setPrompt(canPromptInstall());
    getPushStatus().then(setStatus, () => setStatus("unsupported"));
    loadPublicKey().catch(() => {});
    return onInstallChange(() => setPrompt(canPromptInstall()));
  }, [dismissible]);

  if (!status || hidden || (dismissible && status === "on" && (installed || !prompt))) return null;

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setMsg(null);
    try {
      setMsg(await action());
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "No se pudo completar");
    } finally {
      setBusy(false);
    }
  }
  const activate = () =>
    run(async () => {
      const next = await enablePush();
      setStatus(next);
      return next === "on" ? "Listo: este dispositivo ya recibe las notificaciones." : null;
    });

  return (
    <section className="card stack" aria-label="App y notificaciones" style={{ marginBottom: 12 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 style={{ marginBottom: 0 }}>App y notificaciones</h2>
        {dismissible && (
          <button type="button" className="btn small ghost" aria-label="Ocultar este aviso" onClick={() => (localStorage.setItem(HIDDEN_KEY, "1"), setHidden(true))}>
            <X size={16} />
          </button>
        )}
      </div>
      {!installed && prompt && (
        <button type="button" className="btn" onClick={() => void promptInstall()}>
          <Download size={18} /> Instalar la app de Cetronik
        </button>
      )}
      {!installed && !prompt && platform() === "ios" && <p className="muted">Para instalarla en iPhone: abre esta página en Safari, toca Compartir y luego «Agregar a inicio».</p>}
      {!installed && !prompt && platform() !== "ios" && <p className="muted">Para instalarla, abre el menú del navegador y elige «Instalar app» o «Agregar a pantalla de inicio». Si ya la instalaste, ábrela desde su ícono.</p>}
      {status === "off" && (
        <button type="button" className="btn" disabled={busy} onClick={activate}>
          <BellRing size={18} /> Activar notificaciones
        </button>
      )}
      {status === "needs-install" && <p className="muted">En iPhone las notificaciones se activan desde la app ya instalada (iOS 16.4 o más nuevo).</p>}
      {status === "denied" && <p className="muted">Las notificaciones están bloqueadas. Actívalas en los ajustes del navegador o del celular para esta página.</p>}
      {status === "unsupported" && <p className="muted">Este navegador no permite notificaciones.</p>}
      {status === "on" && !dismissible && (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn" disabled={busy} onClick={() => run(async () => ((await sendTestPush()) ? "Enviada: debe aparecerte ahora." : "No se pudo enviar la prueba."))}>
            Enviar una de prueba
          </button>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => run(async () => (await disablePush(), setStatus("off"), "Notificaciones apagadas en este dispositivo."))}>
            Apagar en este dispositivo
          </button>
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
