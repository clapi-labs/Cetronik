import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { TelegramApi } from "./bot/telegram.js";
import { createOrder } from "./services/orders.js";
import { bogotaDay } from "./services/dashboard.js";
import { buildDigest, sendMorningDigests } from "./services/digest.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
afterAll(() => prisma.$disconnect());

const todayStr = bogotaDay(new Date());
const at = (hour: number) => new Date(`${todayStr}T${String(hour).padStart(2, "0")}:00:00-05:00`);
const shift = (days: number) => new Date(Date.parse(`${todayStr}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

function fakeApi() {
  const sent: { chat: string; text: string }[] = [];
  let fail = false;
  const api: TelegramApi = {
    send: (chat, text) => {
      if (fail) return Promise.reject(new Error("Telegram caído"));
      sent.push({ chat, text });
      return Promise.resolve();
    },
    downloadFile: () => Promise.resolve(Buffer.alloc(0)),
  };
  return { api, sent, setFail: (v: boolean) => (fail = v) };
}

async function tenant(label: string, chats = [`chat-${label}-${suffix}`]) {
  const t = await prisma.tenant.create({ data: { name: `digest-${label}-${suffix}`, telegramChatIds: chats } });
  let n = 0;
  const mk = async (type: string, neededBy?: string) => {
    const i = n++;
    return createOrder(prisma, { tenantId: t.id, customer: { fullName: `Cliente Resumen${"abcdef"[i]} Apellido`, phone: `302300${1000 + i}` }, device: { type, brand: "LG", fault: "No enciende" }, neededBy });
  };
  return { id: t.id, mk };
}

describe("resumen de la mañana", () => {
  it("lista urgentes del más urgente al menos y deja fuera lo lejano", async () => {
    const t = await tenant("lista");
    const hoy = await t.mk("Lavadora", todayStr);
    const pronto = await t.mk("Nevera", shift(2));
    const lejos = await t.mk("Horno", shift(10));
    const vencido = await t.mk("Estufa", shift(1));
    await prisma.order.update({ where: { id: vencido.id }, data: { neededBy: new Date(`${shift(-1)}T00:00:00Z`) } });
    const text = (await buildDigest(prisma, t.id, at(8)))!;
    expect(text).toContain("Urgentes");
    expect(text).not.toContain(lejos.code);
    expect(text.indexOf(vencido.code)).toBeLessThan(text.indexOf(hoy.code));
    expect(text.indexOf(hoy.code)).toBeLessThan(text.indexOf(pronto.code));
  });

  it("cuenta lo que espera retiro y no manda nada si no hay nada", async () => {
    const t = await tenant("vacio");
    expect(await buildDigest(prisma, t.id, at(8))).toBeNull();
    const o = await t.mk("Lavadora");
    await prisma.order.update({ where: { id: o.id }, data: { status: "READY" } });
    expect(await buildDigest(prisma, t.id, at(8))).toContain("retire: 1");
  });

  it("no incluye equipos ya listos ni de otro negocio entre los urgentes", async () => {
    const a = await tenant("aislaA");
    const b = await tenant("aislaB");
    const listo = await a.mk("Lavadora", todayStr);
    await prisma.order.update({ where: { id: listo.id }, data: { status: "READY" } });
    const ajeno = await b.mk("Nevera", todayStr);
    const text = (await buildDigest(prisma, a.id, at(8)))!;
    expect(text).not.toContain("Urgentes");
    expect(text).not.toContain(ajeno.code === listo.code ? "zzz" : ajeno.code + " ·");
  });

  it("sale una sola vez por día y solo desde las 7", async () => {
    const t = await tenant("diario");
    await t.mk("Lavadora", todayStr);
    const f = fakeApi();
    await sendMorningDigests(prisma, f.api, at(6)); // antes de las 7: nada
    expect(f.sent.filter((s) => s.chat === `chat-diario-${suffix}`).length).toBe(0);
    await sendMorningDigests(prisma, f.api, at(8));
    await sendMorningDigests(prisma, f.api, at(9));
    await Promise.all([sendMorningDigests(prisma, f.api, at(10)), sendMorningDigests(prisma, f.api, at(10))]);
    expect(f.sent.filter((s) => s.chat === `chat-diario-${suffix}`).length).toBe(1);
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: t.id } })).lastDigestDay).toBe(todayStr);
  });

  it("si Telegram falla, se reintenta en el siguiente ciclo", async () => {
    const t = await tenant("falla", [`f-${suffix}`]);
    await t.mk("Nevera", todayStr);
    const f = fakeApi();
    f.setFail(true);
    const logs: string[] = [];
    await sendMorningDigests(prisma, f.api, at(8), (m) => logs.push(m));
    expect(logs.length).toBeGreaterThan(0);
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: t.id } })).lastDigestDay).toBeNull();
    f.setFail(false);
    await sendMorningDigests(prisma, f.api, at(8));
    expect(f.sent.filter((s) => s.chat === `f-${suffix}`).length).toBe(1);
  });

  it("un negocio sin chats no recibe nada y manda a cada chat autorizado", async () => {
    const sin = await tenant("sinchat", []);
    await sin.mk("Lavadora", todayStr);
    const dos = await tenant("doschats", [`d1-${suffix}`, `d2-${suffix}`]);
    await dos.mk("Lavadora", todayStr);
    const f = fakeApi();
    await sendMorningDigests(prisma, f.api, at(8));
    expect(f.sent.filter((s) => s.chat.endsWith(`-${suffix}`) && s.chat.startsWith("d")).length).toBe(2);
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: sin.id } })).lastDigestDay).toBeNull();
  });
});
