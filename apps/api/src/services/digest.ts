import type { PrismaClient } from "@prisma/client";
import { isPressing, URGENCY_RANK, urgencyOf } from "../domain/urgency.js";
import { dayText } from "../bot/format.js";
import type { TelegramApi } from "../bot/telegram.js";
import { bogotaDay } from "./dashboard.js";

/** Hora (Colombia) a partir de la cual sale el resumen de la mañana. */
export const DIGEST_HOUR = 7;

const bogotaHour = (d: Date) => Number(new Date(d.getTime() - 5 * 3_600_000).toISOString().slice(11, 13));

/** Texto del resumen de la mañana, o null si no hay nada que decir (no se manda un mensaje vacío). */
export async function buildDigest(prisma: PrismaClient, tenantId: string, now: Date): Promise<string | null> {
  const today = bogotaDay(now);
  const open = await prisma.order.findMany({
    where: { tenantId, status: { in: ["RECEIVED", "QUOTE_SENT", "IN_REPAIR"] }, neededBy: { not: null } },
    select: { code: true, status: true, neededBy: true, deviceType: true, brand: true },
  });
  const urgent = open
    .map((o) => ({ ...o, day: o.neededBy!.toISOString().slice(0, 10) }))
    .map((o) => ({ ...o, urgency: urgencyOf(o.day, o.status, today) }))
    .filter((o) => isPressing(o.urgency))
    .sort((a, b) => URGENCY_RANK[a.urgency!] - URGENCY_RANK[b.urgency!] || a.day.localeCompare(b.day));
  const ready = await prisma.order.count({ where: { tenantId, status: { in: ["READY", "RETURN_READY"] } } });
  if (!urgent.length && !ready) return null;

  const lines = ["☀️ Buenos días, Daniel."];
  if (urgent.length) {
    lines.push("", "⏰ Urgentes:");
    for (const o of urgent) lines.push(`• ${o.code} · ${[o.deviceType, o.brand].filter(Boolean).join(" ")} — ${dayText(o.day, today)}`);
  }
  if (ready) lines.push("", `📦 Esperando que el cliente retire: ${ready}.`);
  return lines.join("\n");
}

/**
 * Manda el resumen a los chats de cada negocio, una sola vez por día. El día se reclama con una actualización
 * condicional (dos procesos a la vez no lo duplican); si el envío falla se devuelve para reintentar en el
 * siguiente ciclo. Devuelve cuántos negocios recibieron el resumen.
 */
export async function sendMorningDigests(prisma: PrismaClient, api: TelegramApi, now: Date, log?: (m: string) => void): Promise<number> {
  if (bogotaHour(now) < DIGEST_HOUR) return 0;
  const today = bogotaDay(now);
  const tenants = await prisma.tenant.findMany({ where: { OR: [{ lastDigestDay: null }, { lastDigestDay: { not: today } }] }, select: { id: true, telegramChatIds: true, lastDigestDay: true } });
  let sent = 0;
  for (const t of tenants) {
    if (!t.telegramChatIds.length) continue;
    const claimed = await prisma.tenant.updateMany({
      where: { id: t.id, OR: [{ lastDigestDay: null }, { lastDigestDay: { not: today } }] },
      data: { lastDigestDay: today },
    });
    if (claimed.count !== 1) continue;
    try {
      const text = await buildDigest(prisma, t.id, now);
      if (text) {
        for (const chat of t.telegramChatIds) await api.send(chat, text);
        sent++;
      }
    } catch (e) {
      log?.(`No se pudo mandar el resumen de la mañana: ${(e as Error).message}`);
      await prisma.tenant.updateMany({ where: { id: t.id, lastDigestDay: today }, data: { lastDigestDay: t.lastDigestDay } });
    }
  }
  return sent;
}
