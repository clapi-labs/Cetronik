/** Instalar el portal como app y activar las notificaciones en este dispositivo (lado del navegador). */
import { api } from "./api";

export type Platform = "ios" | "android" | "other";

export function platform(): Platform {
  const ua = navigator.userAgent;
  // El iPad se presenta como Mac: se distingue por la pantalla táctil.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/.test(ua) ? "android" : "other";
}

/** Abierto desde el ícono de la app, no desde una pestaña del navegador. */
export const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export type PushStatus = "on" | "off" | "denied" | "needs-install" | "unsupported";

export function registerServiceWorker(): Promise<ServiceWorkerRegistration> | null {
  if (!("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
}

export async function getPushStatus(): Promise<PushStatus> {
  // iPhone solo deja notificar desde la app agregada a la pantalla de inicio.
  if (platform() === "ios" && (!isStandalone() || !supported())) return "needs-install";
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted" || localStorage.getItem(OFF_KEY)) return "off";
  const reg = await registerServiceWorker();
  return (await reg?.pushManager.getSubscription()) ? "on" : "off";
}

/** Quien apagó las notificaciones en este dispositivo no las vuelve a tener solas. */
const OFF_KEY = "notificaciones-apagadas";

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const raw = atob((value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

let publicKey: Promise<string> | null = null;

/** La llave del servidor. Se pide antes del toque: en iPhone, suscribirse tiene que pasar sin esperas de red. */
export function loadPublicKey(): Promise<string> {
  publicKey ??= api<{ publicKey: string }>("/push").then(
    (r) => r.publicKey,
    (e: unknown) => {
      publicKey = null;
      throw e;
    },
  );
  return publicKey;
}

async function subscribe(): Promise<void> {
  const [reg, key] = await Promise.all([registerServiceWorker(), loadPublicKey()]);
  if (!reg) throw new Error("Este navegador no tiene notificaciones");
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(key) }));
  await api("/push", { method: "POST", body: JSON.stringify({ subscription: sub.toJSON() }) });
}

export async function enablePush(): Promise<PushStatus> {
  try {
    if ((await Notification.requestPermission()) !== "granted") return Notification.permission === "denied" ? "denied" : "off";
    localStorage.removeItem(OFF_KEY);
    await subscribe();
    return "on";
  } catch (e) {
    throw e instanceof Error ? e : new Error("No se pudieron activar las notificaciones");
  }
}

export async function disablePush(): Promise<void> {
  localStorage.setItem(OFF_KEY, "1");
  const reg = await registerServiceWorker();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await api("/push", { method: "DELETE", body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => null);
  await sub.unsubscribe().catch(() => false);
}

/** Al abrir el portal: si este dispositivo las tenía activas, se guardan con la sesión de ahora. */
export async function syncPush(): Promise<void> {
  if (supported() && Notification.permission === "granted" && !localStorage.getItem(OFF_KEY)) await subscribe();
}

export const sendTestPush = async () => (await api<{ sent: number }>("/push/test", { method: "POST" })).sent > 0;

type InstallPrompt = Event & { prompt: () => Promise<void> };
let installPrompt: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());

/** Android y el computador ofrecen instalar al cargar la página: se guarda la oferta para el botón «Instalar». */
export function captureInstallPrompt(): () => void {
  const onPrompt = (event: Event) => {
    event.preventDefault();
    installPrompt = event as InstallPrompt;
    changed();
  };
  const onInstalled = () => {
    installPrompt = null;
    changed();
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export const canPromptInstall = () => installPrompt !== null;

export function onInstallChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export async function promptInstall(): Promise<void> {
  const prompt = installPrompt;
  if (!prompt) return;
  installPrompt = null;
  await prompt.prompt();
  changed();
}
