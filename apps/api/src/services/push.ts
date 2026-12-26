/**
 * Notificaciones al celular y al computador (Web Push). Les llegan a todos los dispositivos del negocio que las
 * activaron y siguen con la sesión abierta. Un aviso que falla nunca frena lo que lo provocó.
 */
import type { PrismaClient } from "@prisma/client";
import { generateVAPIDKeys, sendNotification, type RequestOptions } from "web-push";

export interface PushMessage {
  title: string;
  body: string;
  /** A dónde lleva al tocarla (ruta del portal). */
  url: string;
  /** Con el mismo tag, la nueva reemplaza a la anterior. */
  tag: string;
}

export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

const BODY_MAX = 180;
const clip = (s: string) => {
  const plain = s.replace(/[*_~]/g, "").replace(/\s+/g, " ").trim();
  return plain.length > BODY_MAX ? `${plain.slice(0, BODY_MAX - 1)}…` : plain;
};
const chatUrl = (phone: string) => `/conversaciones?tel=${encodeURIComponent(phone)}`;

export function inboundPush(m: { phone: string; name?: string; text: string; answer: { answer: string; code: string } | null }): PushMessage {
  const who = m.name ?? m.phone;
  if (m.answer) {
    const verb = m.answer.answer === "APPROVE" ? "aprobó" : "rechazó";
    return { title: `${who} ${verb} la cotización`, body: `Equipo ${m.answer.code}. Toca para responderle.`, url: chatUrl(m.phone), tag: `chat-${m.phone}` };
  }
  return { title: who, body: clip(m.text), url: chatUrl(m.phone), tag: `chat-${m.phone}` };
}

export const failedPush = (phone: string): PushMessage => ({
  title: "No se pudo enviar un mensaje",
  body: `El mensaje para ${phone} no salió. Toca para revisarlo.`,
  url: chatUrl(phone),
  tag: `fallo-${phone}`,
});

export const outboxPush = (count: number): PushMessage => ({
  title: "Tienes mensajes por enviar",
  body: count === 1 ? "Hay 1 mensaje listo para enviar por WhatsApp." : `Hay ${count} mensajes listos para enviar por WhatsApp.`,
  url: "/por-enviar",
  tag: "por-enviar",
});

export const newOrderPush = (o: { id: string; code: string; deviceType: string }, by: string): PushMessage => ({
  title: `Equipo nuevo ${o.code}`,
  body: clip(`${by} registró: ${o.deviceType}.`),
  url: `/equipos/${o.id}`,
  tag: `equipo-${o.id}`,
});

// Solo los servicios de avisos de los navegadores: el servidor no le escribe a una dirección cualquiera.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /\.notify\.windows\.com$/];

export function allowedEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

const VAPID = "web_push_vapid";
type VapidKeys = { publicKey: string; privateKey: string };

/** Las llaves con que se firma cada aviso: se crean solas la primera vez y quedan en la base. */
export async function getVapidKeys(prisma: PrismaClient): Promise<VapidKeys> {
  const row = await prisma.setting.findUnique({ where: { key: VAPID } });
  if (row) return row.value as unknown as VapidKeys;
  // Si dos peticiones las crean a la vez, gana la primera y ambas leen esa.
  await prisma.setting.createMany({ data: [{ key: VAPID, value: { ...generateVAPIDKeys() } }], skipDuplicates: true });
  return (await prisma.setting.findUniqueOrThrow({ where: { key: VAPID } })).value as unknown as VapidKeys;
}

export async function saveSubscription(prisma: PrismaClient, sessionId: string, sub: Subscription, origin: string) {
  const data = { sessionId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, origin };
  await prisma.pushSubscription.upsert({ where: { endpoint: sub.endpoint }, create: { endpoint: sub.endpoint, ...data }, update: data });
}

export async function deleteSubscription(prisma: PrismaClient, sessionId: string, endpoint: string) {
  await prisma.pushSubscription.deleteMany({ where: { sessionId, endpoint } });
}

export type Sender = (sub: Subscription, payload: string, options: RequestOptions) => Promise<unknown>;
let deliver: Sender = (sub, payload, options) => sendNotification(sub, payload, options);
/** Solo para pruebas: sin argumentos, vuelve al envío real. */
export function setPushSender(fn?: Sender) {
  deliver = fn ?? ((sub, payload, options) => sendNotification(sub, payload, options));
}

/** Manda el aviso a los dispositivos del negocio con sesión abierta. Devuelve a cuántos llegó. */
export async function notify(
  prisma: PrismaClient,
  tenantId: string,
  message: PushMessage,
  opts: { sessionId?: string; exceptSessionId?: string; log?: (m: string) => void } = {},
): Promise<number> {
  try {
    const subs = await prisma.pushSubscription.findMany({
      where: {
        session: {
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: { tenantId, active: true },
          ...(opts.sessionId ? { id: opts.sessionId } : opts.exceptSessionId ? { id: { not: opts.exceptSessionId } } : {}),
        },
      },
    });
    if (subs.length === 0) return 0;
    const keys = await getVapidKeys(prisma);
    const results = await Promise.all(
      subs.map(async (s) => {
        try {
          await deliver({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message), {
            TTL: 12 * 3600,
            urgency: "high",
            timeout: 10_000,
            // Apple exige como remitente una dirección https:// o mailto:.
            vapidDetails: { subject: s.origin.startsWith("https://") ? s.origin : "https://localhost", ...keys },
          });
          return 1;
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          // El dispositivo ya no la acepta (desinstaló o bloqueó): se borra.
          if (status === 404 || status === 410) await prisma.pushSubscription.deleteMany({ where: { id: s.id } });
          else opts.log?.(`Notificaciones: no se pudo avisar (${status ?? (e instanceof Error ? e.message : String(e))})`);
          return 0;
        }
      }),
    );
    return results.reduce<number>((sum, n) => sum + n, 0);
  } catch (e) {
    opts.log?.(`Notificaciones: ${e instanceof Error ? e.message : String(e)}`);
    return 0;
  }
}
