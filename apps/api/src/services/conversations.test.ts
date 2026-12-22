import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { buildApp } from "../app.js";
import { hashPassword } from "../auth/password.js";
import { isWithinBusinessHours } from "../domain/businessHours.js";
import { changeStatus, createOrder } from "./orders.js";
import { answerQuote, sendQuote } from "./quotes.js";
import { listConversations, queueCustomerNotice, recordMessage, sendAgentMessage, updateConversation } from "./conversations.js";
import { quoteReminderMessage } from "../messages/templates.js";
import { SHOP_LOCATION } from "../domain/shop.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let tenantId: string;
const customer = { fullName: "Daniela Rojas Vega", phone: "3157778899" };
const PHONE = "+573157778899";

const outbound = async (orderId: string) =>
  prisma.message.findMany({ where: { orderId, role: "BOT" }, orderBy: { createdAt: "asc" } });

beforeAll(async () => {
  tenantId = (await prisma.tenant.create({ data: { name: `conv-${suffix}` } })).id;
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("avisos automáticos al cliente", () => {
  it("cada etapa deja su mensaje y la reparación no deja ninguno", async () => {
    const o = await createOrder(prisma, {
      tenantId, customer, device: { type: "Lavadora", brand: "LG", fault: "No desagua" }, deposit: { amount: 20000, paid: true },
    });
    await sendQuote(prisma, o.id, { laborCost: 60000, partsCost: 40000 });
    await answerQuote(prisma, o.id, { kind: "APPROVE", payNow: false }); // pasa a reparación
    await changeStatus(prisma, o.id, "READY");
    await changeStatus(prisma, o.id, "DELIVERED");

    const msgs = await outbound(o.id);
    expect(msgs.map((m) => m.template)).toEqual(["reception", "quote", "ready", "delivered"]);
    expect(msgs[0]!.body).toContain(o.code);
    expect(msgs[0]!.body).toContain("Hola Daniela");
    expect(msgs[1]!.body).toMatch(/100.000/);
    expect(msgs[1]!.body).not.toMatch(/Mano de obra|Repuestos/); // solo el precio total
    expect(msgs[2]!.body).toMatch(/Saldo por pagar: .*80\.000/); // 100.000 menos el abono de 20.000
    expect(msgs[3]!.body).toContain("Gracias");
  });

  it("todos quedan en cola para el horario de atención", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device: { type: "TV", fault: "No enciende" } });
    for (const m of await outbound(o.id)) {
      expect(m.status).toBe("QUEUED");
      expect(isWithinBusinessHours(m.scheduledAt)).toBe(true);
    }
  });

  it("la cotización actualizada y el rechazo usan su propio texto", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device: { type: "Nevera", fault: "No enfría" } });
    await sendQuote(prisma, o.id, { laborCost: 90000, partsCost: 60000 });
    await answerQuote(prisma, o.id, { kind: "WANTS_TO_TALK", message: "Muy caro" });
    await sendQuote(prisma, o.id, { laborCost: 70000, partsCost: 60000 });
    await answerQuote(prisma, o.id, { kind: "REJECT" });
    expect((await outbound(o.id)).map((m) => m.template)).toEqual(["reception", "quote", "quote_updated", "return_rejected"]);
  });

  it("si no tiene reparación, el aviso explica el motivo", async () => {
    const o = await createOrder(prisma, { tenantId, customer, device: { type: "Plancha", fault: "x" } });
    await changeStatus(prisma, o.id, "RETURN_READY", { returnReason: "No hay repuesto disponible" });
    const last = (await outbound(o.id)).at(-1)!;
    expect(last.template).toBe("return_unrepairable");
    expect(last.body).toContain("no hay repuesto disponible");
  });

  it("todo cae en una sola conversación por número", async () => {
    expect(await prisma.conversation.count({ where: { tenantId, phone: PHONE } })).toBe(1);
  });
});

describe("conversación y atención humana", () => {
  it("un mensaje del cliente pide ayuda y la respuesta del taller lo da por atendido", async () => {
    const t = (await prisma.tenant.create({ data: { name: `help-${suffix}` } })).id;
    await recordMessage(prisma, { tenantId: t, phone: PHONE, role: "CUSTOMER", body: "¿Cuánto se demora?" });
    let list = await listConversations(prisma, t);
    expect(list[0]!.needsHelp).toBe(true);
    expect(list[0]!.lastText).toBe("¿Cuánto se demora?");

    const c = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    await sendAgentMessage(prisma, t, c.id, "  Entre 3 y 5 días.  ");
    list = await listConversations(prisma, t);
    expect(list[0]!.needsHelp).toBe(false);
    expect(list[0]!.lastRole).toBe("AGENT");
    await expect(sendAgentMessage(prisma, t, c.id, "   ")).rejects.toThrow();
  });

  it("al intervenir, los avisos automáticos se retienen y al devolver el chat se liberan", async () => {
    const t = (await prisma.tenant.create({ data: { name: `pause-${suffix}` } })).id;
    const o = await createOrder(prisma, { tenantId: t, customer, device: { type: "Licuadora", fault: "x" } });
    const conv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    const cust = await prisma.customer.findFirstOrThrow({ where: { tenantId: t } });
    await updateConversation(prisma, t, conv.id, "pause");

    await queueCustomerNotice(prisma, { tenantId: t, customerId: cust.id, phone: cust.phone, orderId: o.id, message: quoteReminderMessage({ customerName: cust.fullName, code: o.code, deviceType: "Licuadora" }), automatic: true });
    const held = await prisma.message.findMany({ where: { orderId: o.id, template: "quote_reminder" } });
    expect(held[0]!.status).toBe("HELD");

    await updateConversation(prisma, t, conv.id, "resume");
    expect((await prisma.message.findUniqueOrThrow({ where: { id: held[0]!.id } })).status).toBe("QUEUED");
  });

  it("los avisos de etapa que provoca Daniel salen aunque esté atendiendo el chat", async () => {
    const t = (await prisma.tenant.create({ data: { name: `stage-${suffix}` } })).id;
    const o = await createOrder(prisma, { tenantId: t, customer, device: { type: "Licuadora", fault: "x" } });
    const conv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    await updateConversation(prisma, t, conv.id, "pause");

    await sendQuote(prisma, o.id, { laborCost: 30000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");
    const out = await prisma.message.findMany({ where: { orderId: o.id, direction: "OUT" } });
    expect(out.map((m) => m.template).sort()).toEqual(["quote", "ready", "reception"]);
    expect(out.every((m) => m.status === "QUEUED")).toBe(true);
  });

  it("la bandeja pone primero los chats que piden ayuda", async () => {
    const t = (await prisma.tenant.create({ data: { name: `order-${suffix}` } })).id;
    await recordMessage(prisma, { tenantId: t, phone: "+573001110001", role: "BOT", body: "aviso" });
    await recordMessage(prisma, { tenantId: t, phone: "+573001110002", role: "CUSTOMER", body: "ayuda" });
    await recordMessage(prisma, { tenantId: t, phone: "+573001110003", role: "BOT", body: "otro aviso" });
    const list = await listConversations(prisma, t);
    expect(list[0]!.phone).toBe("+573001110002");
  });
});

describe("API de conversaciones", () => {
  it("exige sesión y no mezcla negocios", async () => {
    const app = await buildApp(prisma, { SESSION_SECRET: "x".repeat(40), NODE_ENV: "test" });
    const mk = async (name: string) => {
      const t = (await prisma.tenant.create({ data: { name: `${name}-${suffix}` } })).id;
      const u = `${name}_${suffix}`;
      await prisma.user.create({ data: { username: u, passwordHash: await hashPassword("clave-segura-123"), tenantId: t } });
      const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username: u, password: "clave-segura-123" }, remoteAddress: `10.1.${name === "x1" ? 1 : 2}.1` });
      return { t, cookie: `${r.cookies[0]!.name}=${r.cookies[0]!.value}` };
    };
    const a = await mk("x1");
    const b = await mk("x2");
    await recordMessage(prisma, { tenantId: a.t, phone: PHONE, role: "CUSTOMER", body: "hola" });
    const conv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: a.t } });

    expect((await app.inject({ method: "GET", url: "/conversations" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/conversations", headers: { cookie: a.cookie } })).json()).toHaveLength(1);
    expect((await app.inject({ method: "GET", url: "/conversations", headers: { cookie: b.cookie } })).json()).toHaveLength(0);
    expect((await app.inject({ method: "GET", url: `/conversations/${conv.id}`, headers: { cookie: b.cookie } })).statusCode).toBe(404);
    expect((await app.inject({ method: "POST", url: `/conversations/${conv.id}/messages`, headers: { cookie: b.cookie }, payload: { text: "intruso" } })).statusCode).toBe(404);

    const sent = await app.inject({ method: "POST", url: `/conversations/${conv.id}/messages`, headers: { cookie: a.cookie }, payload: { text: "Hola, con gusto" } });
    expect(sent.statusCode).toBe(201);
    const thread = (await app.inject({ method: "GET", url: `/conversations/${conv.id}`, headers: { cookie: a.cookie } })).json();
    expect(thread.messages.map((m: { role: string }) => m.role)).toEqual(["CUSTOMER", "AGENT"]);
    await app.close();
  });

  it("manda la ubicación del local como mapa, también en respuesta a un mensaje", async () => {
    const app = await buildApp(prisma, { SESSION_SECRET: "x".repeat(40), NODE_ENV: "test" });
    const mk = async (name: string, ip: string) => {
      const t = (await prisma.tenant.create({ data: { name: `${name}-${suffix}` } })).id;
      const u = `${name}_${suffix}`;
      await prisma.user.create({ data: { username: u, passwordHash: await hashPassword("clave-segura-123"), tenantId: t } });
      const r = await app.inject({ method: "POST", url: "/auth/login", payload: { username: u, password: "clave-segura-123" }, remoteAddress: ip });
      return { t, cookie: `${r.cookies[0]!.name}=${r.cookies[0]!.value}` };
    };
    const a = await mk("loc1", "10.1.3.1");
    const b = await mk("loc2", "10.1.4.1");
    const question = await recordMessage(prisma, { tenantId: a.t, phone: PHONE, role: "CUSTOMER", body: "¿Dónde quedan?" });
    const conv = await prisma.conversation.findFirstOrThrow({ where: { tenantId: a.t } });
    const send = (cookie: string, payload: object = {}) => app.inject({ method: "POST", url: `/conversations/${conv.id}/location`, headers: { cookie }, payload });

    expect((await app.inject({ method: "POST", url: `/conversations/${conv.id}/location`, payload: {} })).statusCode).toBe(401);
    expect((await send(b.cookie)).statusCode).toBe(404);
    expect((await send(a.cookie, { replyToId: question.id })).statusCode).toBe(201);

    const thread = (await app.inject({ method: "GET", url: `/conversations/${conv.id}`, headers: { cookie: a.cookie } })).json();
    const sent = thread.messages.at(-1);
    expect(sent).toMatchObject({
      role: "AGENT",
      kind: "location",
      status: "QUEUED",
      preview: "📍 Cetronik Cali",
      replyTo: { id: question.id },
      location: { name: "Cetronik Cali", address: "Cl. 42 #84-12, Comuna 17, Cali, Valle del Cauca", latitude: SHOP_LOCATION.latitude, longitude: SHOP_LOCATION.longitude },
    });
    expect(thread.messages[0].location).toBeNull();
    const [chat] = await listConversations(prisma, a.t);
    expect(chat).toMatchObject({ lastText: "📍 Cetronik Cali", lastRole: "AGENT", needsHelp: false });
    await app.close();
  });
});
