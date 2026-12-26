/** Salud del sistema y costos: cifras para el desarrollador. Nunca llevan datos de clientes. */
import type { PrismaClient } from "@prisma/client";
import { startOfBogotaDay, bogotaDay } from "./dashboard.js";
import { dbIsUp } from "./watchdog.js";

/** Un mensaje en cola que ya debió salir hace más de esto indica que algo no está enviando. */
const STUCK_AFTER = 5 * 60_000;

export async function systemHealth(prisma: PrismaClient, tenantId: string, opts: { whatsappToken: boolean; manual?: boolean; now?: Date }) {
  const now = opts.now ?? new Date();
  const ofTenant = { conversation: { tenantId } };
  const [up, size, tenant, lastIn, lastOut, stuck, failed] = await Promise.all([
    dbIsUp(prisma),
    prisma.$queryRaw<{ bytes: bigint }[]>`SELECT pg_database_size(current_database()) AS bytes`,
    prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { whatsappNumberId: true } }),
    prisma.message.findFirst({ where: { ...ofTenant, direction: "IN" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.message.findFirst({ where: { ...ofTenant, direction: "OUT", sentAt: { not: null } }, orderBy: { sentAt: "desc" }, select: { sentAt: true } }),
    prisma.message.count({ where: { ...ofTenant, direction: "OUT", status: "QUEUED", scheduledAt: { lt: new Date(now.getTime() - STUCK_AFTER) } } }),
    prisma.message.count({ where: { ...ofTenant, direction: "OUT", status: "FAILED", scheduledAt: { gt: new Date(now.getTime() - 24 * 3_600_000), lte: now } } }),
  ]);
  return {
    checkedAt: now,
    database: { up, sizeBytes: Number(size[0]!.bytes) },
    server: { uptimeSeconds: Math.floor(process.uptime()), memoryBytes: process.memoryUsage().rss },
    whatsapp: {
      configured: opts.whatsappToken && !!tenant.whatsappNumberId,
      lastReceivedAt: lastIn?.createdAt ?? null,
      lastSentAt: lastOut?.sentAt ?? null,
      // En modo manual lo que está en cola espera a una persona: no es una falla.
      stuck: opts.manual ? 0 : stuck,
      failed24h: failed,
    },
  };
}

/** Consumo del mes en curso (hora de Colombia) y lo que cuesta, con las tarifas que escriba el desarrollador. */
export async function systemUsage(prisma: PrismaClient, tenantId: string, now: Date = new Date()) {
  const month = bogotaDay(now).slice(0, 7);
  const from = startOfBogotaDay(`${month}-01`);
  const ofTenant = { conversation: { tenantId } };
  const [rates, sent, templates, received, chatFiles, photos] = await Promise.all([
    prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { templateCost: true, serverMonthlyCost: true } }),
    prisma.message.count({ where: { ...ofTenant, direction: "OUT", sentAt: { gte: from } } }),
    prisma.message.groupBy({ by: ["sentAsTemplate"], where: { ...ofTenant, sentAsTemplate: { not: null }, sentAt: { gte: from } }, _count: true }),
    prisma.message.count({ where: { ...ofTenant, direction: "IN", createdAt: { gte: from } } }),
    prisma.messageMedia.aggregate({ where: { message: ofTenant }, _sum: { sizeBytes: true } }),
    prisma.attachment.aggregate({ where: { order: { tenantId } }, _sum: { sizeBytes: true } }),
  ]);
  const byTemplate = templates.map((t) => ({ name: t.sentAsTemplate!, count: t._count })).sort((a, b) => b.count - a.count);
  const templateCount = byTemplate.reduce((sum, t) => sum + t.count, 0);
  const whatsappCost = rates.templateCost === null ? null : templateCount * rates.templateCost;
  return {
    month,
    messages: { sent, templates: templateCount, free: sent - templateCount, received, byTemplate },
    storageBytes: (chatFiles._sum.sizeBytes ?? 0) + (photos._sum.sizeBytes ?? 0),
    rates,
    costs: { whatsapp: whatsappCost, server: rates.serverMonthlyCost, total: (whatsappCost ?? 0) + (rates.serverMonthlyCost ?? 0) },
  };
}
