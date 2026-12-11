import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { buildApp } from "./app.js";
import { LoginThrottle } from "./auth/loginThrottle.js";
import { hashPassword } from "./auth/password.js";
import { handleTelegramUpdate } from "./bot/engine.js";
import { parseInstruction, stripOrderCode } from "./bot/intent.js";
import { validateRecord } from "./bot/template.js";
import { buildStoreExport } from "./export/storeReport.js";
import { listConversations, updateConversation } from "./services/conversations.js";
import { bogotaDay } from "./services/dashboard.js";
import { changeStatus, createOrder, setDeposit, updateOrder } from "./services/orders.js";
import { NotFoundError } from "./errors.js";
import { addPhoto, deletePhoto } from "./services/photos.js";
import { anonymizeCustomer, exportCustomerData } from "./services/privacy.js";
import { answerQuote, sendQuote } from "./services/quotes.js";
import { dispatchDueReminders, listReminders } from "./services/reminders.js";
import { resetUserPassword } from "./services/users.js";
import { pruneInboundEvents } from "./webhooks/routes.js";

/**
 * Fallos encontrados en la auditoría del código: cada prueba reproduce uno y evita que vuelva.
 * Requiere la base local con migraciones; cada caso usa su propio negocio.
 */
const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let seq = 0;
const tenant = async () => (await prisma.tenant.create({ data: { name: `reg-${suffix}-${++seq}` } })).id;
afterAll(() => prisma.$disconnect());

const ana = { fullName: "Ana María Torres", phone: "3001000001" };
const luis = { fullName: "Luis Felipe Díaz", phone: "3001000001" }; // mismo celular (familia)
const device = { type: "Lavadora", brand: "LG", fault: "No enciende" };
const order = (tenantId: string, customer = ana) => createOrder(prisma, { tenantId, customer, device });
const payments = (orderId: string) => prisma.payment.findMany({ where: { orderId } });
const settle = <T>(n: number, fn: () => Promise<T>) => Promise.allSettled(Array.from({ length: n }, fn));
/** Un martes a las 10:00 de Colombia, lejos en el futuro: todo lo programado ya venció. */
const FAR = new Date("2030-01-08T15:00:00Z");
const TODAY = "2026-12-08";

describe("acciones simultáneas sobre un mismo equipo", () => {
  it("«entregar» varias veces a la vez cobra el saldo y avisa una sola vez", async () => {
    const t = await tenant();
    const o = await order(t);
    await sendQuote(prisma, o.id, { laborCost: 100_000, partsCost: 0 });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY");

    const results = await settle(6, () => changeStatus(prisma, o.id, "DELIVERED"));

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await payments(o.id)).map((p) => p.amount)).toEqual([100_000]);
    expect(await prisma.message.count({ where: { orderId: o.id, template: "delivered" } })).toBe(1);
  });

  it("marcar el abono como recibido varias veces a la vez registra un solo pago", async () => {
    const t = await tenant();
    const o = await order(t);
    await settle(6, () => setDeposit(prisma, o.id, { amount: 20_000, paid: true }));
    expect((await payments(o.id)).map((p) => p.amount)).toEqual([20_000]);
  });

  it("dos cotizaciones a la vez quedan como versiones seguidas, sin error interno", async () => {
    const t = await tenant();
    const o = await order(t);
    const results = await settle(4, () => sendQuote(prisma, o.id, { laborCost: 50_000, partsCost: 0 }));
    expect(results.map((r) => r.status)).toEqual(Array(4).fill("fulfilled"));
    const quotes = await prisma.quote.findMany({ where: { orderId: o.id }, orderBy: { version: "asc" } });
    expect(quotes.map((q) => [q.version, q.status])).toEqual([[1, "SUPERSEDED"], [2, "SUPERSEDED"], [3, "SUPERSEDED"], [4, "SENT"]]);
    expect(await prisma.reminder.count({ where: { orderId: o.id, kind: "QUOTE_DAILY", cancelledAt: null } })).toBe(5);
  });
});

describe("lo que Daniel escribe no se malinterpreta", () => {
  const intents = (line: string) => {
    const r = parseInstruction(line, TODAY);
    return "error" in r ? "error" : r.instructions.map((i) => ({ code: i.code, ...i.intent }));
  };

  it.each([
    "A-11 abono 50 mil no pagado",
    "A-11 abono 50 mil no ha pagado",
    "A-11 abono 50 mil todavía no recibido",
  ])("«%s» queda pendiente, no recibido", (line) => {
    expect(intents(line)).toEqual([{ code: "A-11", kind: "deposit", amount: 50_000, paid: false }]);
  });

  it.each([
    "A-11 todavía no está listo",
    "A-11 no quedó reparado",
    "A-11 aún no se ha entregado",
    "A-11 el cliente no lo ha recogido",
    "A-11 no ha aprobado todavía",
    "A-11 el cliente aún no aprueba",
  ])("«%s» no cambia la etapa", (line) => {
    expect(intents(line)).toBe("error");
  });

  it("una negación posterior no impide la acción", () => {
    expect(intents("A-11 listo, no cobrar todavía")).toEqual([{ code: "A-11", kind: "ready" }]);
    expect(intents("A-11 el cliente no aprobó")).toEqual([{ code: "A-11", kind: "reject" }]);
  });

  it("al pie de una foto solo se quita el código de ese equipo", () => {
    expect(stripOrderCode("A-00 golpe a 5 cm del borde, ver a-0", "A-00").replace(/\s+/g, " ").trim()).toBe("golpe a 5 cm del borde, ver");
    expect(stripOrderCode("a0 se parece al B-12", "A-00").trim()).toBe("se parece al B-12");
  });

  it("«pago pendiente» queda pendiente y «ya pagado» como recibido", () => {
    expect(intents("A-11 abono 50 mil pago pendiente")).toEqual([{ code: "A-11", kind: "deposit", amount: 50_000, paid: false }]);
    expect(intents("A-11 abono 50 mil, pendiente de pago")).toEqual([{ code: "A-11", kind: "deposit", amount: 50_000, paid: false }]);
    expect(intents("A-11 abono 50 mil ya pagado")).toEqual([{ code: "A-11", kind: "deposit", amount: 50_000, paid: true }]);
    expect(intents("A-11 abono 50 mil recibido, falta el resto")).toEqual([{ code: "A-11", kind: "deposit", amount: 50_000, paid: true }]);
  });

  it("en la plantilla, «Abono: 50 mil no recibido» queda pendiente", () => {
    const { value } = validateRecord({ name: "Ana Torres", phone: "3001000001", type: "TV", fault: "no prende", deposit: "50 mil no recibido", consent: "sí" }, TODAY);
    expect(value).toMatchObject({ depositAmount: 50_000, depositPaid: false });
  });
});

describe("avisos que ya no aplican", () => {
  it("un recordatorio retenido se descarta cuando el equipo cambia de etapa y no sale al devolver el chat", async () => {
    const t = await tenant();
    const o = await order(t);
    await sendQuote(prisma, o.id, { laborCost: 100_000, partsCost: 0 });
    const chat = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    await updateConversation(prisma, t, chat.id, "pause");
    await dispatchDueReminders(prisma, FAR, { tenantId: t });
    const held = await prisma.message.findFirstOrThrow({ where: { orderId: o.id, template: "quote_reminder" } });
    expect(held.status).toBe("HELD");

    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await updateConversation(prisma, t, chat.id, "resume");

    expect((await prisma.message.findUniqueOrThrow({ where: { id: held.id } })).status).toBe("CANCELLED");
    expect((await listReminders(prisma, t, "next", FAR)).counts.needs).toBe(0);
    const reminder = await prisma.reminder.findUniqueOrThrow({ where: { messageId: held.id } });
    expect([reminder.sentAt, reminder.cancelledAt !== null]).toEqual([null, true]);
  });

  it("al corregir el celular, el aviso retenido pasa a un chat libre y queda en cola", async () => {
    const t = await tenant();
    const o = await order(t);
    await sendQuote(prisma, o.id, { laborCost: 100_000, partsCost: 0 });
    const chat = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    await updateConversation(prisma, t, chat.id, "pause");
    await dispatchDueReminders(prisma, FAR, { tenantId: t });

    await updateOrder(prisma, o.id, { customerPhone: "3009999999" });

    expect(await prisma.message.count({ where: { orderId: o.id, status: "HELD" } })).toBe(0);
  });
});

describe("datos personales con un celular compartido", () => {
  it("borrar los datos de un cliente no borra los de quien comparte el celular", async () => {
    const t = await tenant();
    const gone = await order(t, ana);
    const other = await order(t, luis);
    await changeStatus(prisma, gone.id, "RETURN_READY");
    await changeStatus(prisma, gone.id, "DELIVERED");

    const exported = await exportCustomerData(prisma, t, gone.customerId);
    expect(exported.messages.some((m) => m.body.includes(other.code))).toBe(false);

    await anonymizeCustomer(prisma, t, gone.customerId);

    expect(await prisma.message.count({ where: { orderId: gone.id } })).toBe(0);
    expect(await prisma.message.count({ where: { orderId: other.id } })).toBeGreaterThan(0);
    const chat = await prisma.conversation.findFirstOrThrow({ where: { tenantId: t } });
    expect(chat).toMatchObject({ phone: "+573001000001", customerId: other.customerId });
  });

  it("el chat de un cliente anonimizado ya no aparece en la bandeja", async () => {
    const t = await tenant();
    const o = await order(t);
    await changeStatus(prisma, o.id, "RETURN_READY");
    await changeStatus(prisma, o.id, "DELIVERED");
    await anonymizeCustomer(prisma, t, o.customerId);
    expect(await listConversations(prisma, t)).toEqual([]);
  });
});

describe("cierre del almacén con muchas ventas", () => {
  it("el archivo para el contador trae todas las ventas, no solo las primeras 1.000", async () => {
    const t = await tenant();
    const now = new Date();
    await prisma.productSale.createMany({ data: Array.from({ length: 1005 }, (_, i) => ({ tenantId: t, number: i + 1, total: 1000, totalCost: 500, soldAt: now })) });
    const day = bogotaDay(now);
    const x = await buildStoreExport(prisma, t, { from: day, to: day });
    expect(x.sales).toHaveLength(1005);
    expect(x.report.sales.count).toBe(1005);
  }, 60_000);
});

describe("portal", () => {
  const config = { SESSION_SECRET: "s".repeat(40), NODE_ENV: "test" as const };
  const PASSWORD = "una clave bien larga 2026";
  const login = async () => {
    const t = await tenant();
    const username = `reg_${suffix}_${++seq}`;
    await prisma.user.create({ data: { tenantId: t, username, role: "OWNER", passwordHash: await hashPassword(PASSWORD) } });
    const app = await buildApp(prisma, config);
    const res = await app.inject({ method: "POST", url: "/auth/login", payload: { username, password: PASSWORD } });
    const cookie = res.cookies[0]!;
    const call = (method: "GET" | "POST", url: string, payload?: Record<string, unknown>) =>
      app.inject({ method, url, cookies: { [cookie.name]: cookie.value }, ...(payload ? { payload } : {}) });
    return { t, app, call, username };
  };

  it("tras 5 intentos fallidos, tampoco se puede seguir probando la contraseña desde «Cambiar contraseña»", async () => {
    const { app, call, username } = await login();
    for (let i = 0; i < 5; i++) await app.inject({ method: "POST", url: "/auth/login", payload: { username, password: "mala" } });
    const res = await call("POST", "/auth/password", { current: PASSWORD, next: "otra clave bien larga 2027" });
    expect(res.statusCode).toBe(429);
    await app.close();
  });
});

describe("bot: un fallo del sistema al confirmar no pierde la acción", () => {
  it("la deja pendiente para reintentar y le avisa a Daniel", async () => {
    const t = await tenant();
    const o = await order(t);
    const sent: string[] = [];
    let broken = false;
    const flaky = prisma.$extends({
      query: {
        quote: {
          create({ args, query }) {
            if (broken) throw new Error("la base se cayó");
            return query(args);
          },
        },
      },
    }) as unknown as PrismaClient;
    const api = { send: (_chat: string, text: string) => Promise.resolve(void sent.push(text)), downloadFile: () => Promise.resolve(Buffer.alloc(0)) };
    const say = (text: string, updateId: number) =>
      handleTelegramUpdate({ prisma: flaky, api, log: () => {} }, { updateId, chatId: "1", text, callbackData: null }, { tenantId: t });

    await say(`${o.code} la cotización es de 90000`, 1);
    broken = true;
    await say("sí", 2);
    expect(sent.at(-1)).toContain("vuelve a responder SÍ");
    expect(await prisma.botPending.count({ where: { tenantId: t } })).toBe(1);

    broken = false;
    await say("sí", 3);
    expect(sent.at(-1)).toContain("cotización v1");
    expect(await prisma.botPending.count({ where: { tenantId: t } })).toBe(0);
  });
});

describe("limpieza y dobles toques", () => {
  it("borrar dos veces a la vez la misma foto no falla por dentro y deja una sola nota", async () => {
    const t = await tenant();
    const o = await order(t);
    const bytes = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100, 1)]);
    await addPhoto(prisma, t, o.id, { bytes, source: "PORTAL" });
    const photo = await prisma.attachment.findFirstOrThrow({ where: { orderId: o.id }, select: { id: true } });

    const results = await settle(4, () => deletePhoto(prisma, t, photo.id));

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(NotFoundError);
    expect(await prisma.orderEvent.count({ where: { orderId: o.id, type: "PHOTO_DELETED" } })).toBe(1);
  });

  it("una contraseña nueva puesta por el dueño quita el bloqueo por intentos", async () => {
    const t = await tenant();
    const hash = await hashPassword("una clave bien larga 2026");
    const owner = await prisma.user.create({ data: { tenantId: t, username: `jefe_${suffix}`, role: "OWNER", passwordHash: hash } });
    const user = await prisma.user.create({ data: { tenantId: t, username: `bloq_${suffix}`, role: "OPERATOR", passwordHash: hash } });
    const throttle = new LoginThrottle(prisma);
    for (let i = 0; i < 6; i++) await throttle.fail(user.username);
    expect(await throttle.retryAfter(user.username)).toBeGreaterThan(0);

    await resetUserPassword(prisma, t, owner.id, user.id, "otra clave bien larga 2027");

    expect(await throttle.retryAfter(user.username)).toBe(0);
  });

  it("los eventos de webhook de hace más de 30 días se borran; los recientes se conservan", async () => {
    const old = `viejo-${suffix}`;
    const recent = `nuevo-${suffix}`;
    await prisma.inboundEvent.create({ data: { channel: "TELEGRAM", externalId: old, receivedAt: new Date(Date.now() - 31 * 86_400_000) } });
    await prisma.inboundEvent.create({ data: { channel: "TELEGRAM", externalId: recent } });

    await pruneInboundEvents(prisma);

    const left = await prisma.inboundEvent.findMany({ where: { externalId: { in: [old, recent] } }, select: { externalId: true } });
    expect(left.map((e) => e.externalId)).toEqual([recent]);
  });
});

describe("bot: registrar y cotizar no se duplican aunque se pierda la respuesta de la base", () => {
  it("si el cambio quedó guardado, repetir el «sí» no lo guarda dos veces", async () => {
    const t = await tenant();
    const o = await order(t);
    const sent: string[] = [];
    let lost = false;
    // La transacción se confirma, pero la respuesta no llega.
    const lossy = new Proxy(prisma, {
      get(target, key) {
        if (key !== "$transaction" || !lost) return Reflect.get(target, key) as unknown;
        return async (fn: Parameters<PrismaClient["$transaction"]>[0]) => {
          await target.$transaction(fn);
          throw new Error("se perdió la respuesta");
        };
      },
    });
    const api = { send: (_chat: string, text: string) => Promise.resolve(void sent.push(text)), downloadFile: () => Promise.resolve(Buffer.alloc(0)) };
    const say = (text: string, updateId: number) =>
      handleTelegramUpdate({ prisma: lossy, api, log: () => {} }, { updateId, chatId: "1", text, callbackData: null }, { tenantId: t });

    await say(`${o.code} la cotización es de 90000`, 1);
    lost = true;
    await say("sí", 2);
    expect(sent.at(-1)).toContain("Revisa en el portal");
    lost = false;
    await say("sí", 3);

    expect(sent.at(-1)).toContain("No tengo nada pendiente");
    expect(await prisma.quote.count({ where: { orderId: o.id } })).toBe(1);
  });

  it("dos «sí» a la vez registran un solo equipo", async () => {
    const t = await tenant();
    const sent: string[] = [];
    const api = { send: (_chat: string, text: string) => Promise.resolve(void sent.push(text)), downloadFile: () => Promise.resolve(Buffer.alloc(0)) };
    const say = (text: string, updateId: number) =>
      handleTelegramUpdate({ prisma, api, log: () => {} }, { updateId, chatId: "1", text, callbackData: null }, { tenantId: t });

    await say("Nombre: Marta Ruiz\nCelular: 3015556677\nEquipo: Licuadora\nFalla: no prende\nAutorizó datos: sí", 1);
    await Promise.all([say("sí", 2), say("sí", 3), say("sí", 4)]);

    expect(await prisma.order.count({ where: { tenantId: t } })).toBe(1);
    expect(await prisma.botPending.count({ where: { tenantId: t } })).toBe(0);
  });

  it("una acción que el negocio rechaza deja de estar pendiente", async () => {
    const t = await tenant();
    const o = await order(t);
    const sent: string[] = [];
    const api = { send: (_chat: string, text: string) => Promise.resolve(void sent.push(text)), downloadFile: () => Promise.resolve(Buffer.alloc(0)) };
    const say = (text: string, updateId: number) =>
      handleTelegramUpdate({ prisma, api, log: () => {} }, { updateId, chatId: "1", text, callbackData: null }, { tenantId: t });

    await say(`${o.code} la cotización es de 90000`, 1);
    await changeStatus(prisma, o.id, "RETURN_READY", { returnReason: "no hay repuesto" });
    await say("sí", 2);

    expect(sent.at(-1)).toContain("⚠️");
    expect(await prisma.botPending.count({ where: { tenantId: t } })).toBe(0);
  });
});

describe("fotos: no se guardan la ubicación ni los datos del celular", () => {
  const photo = () => sharp({ create: { width: 400, height: 200, channels: 3, background: "#336699" } });
  const stored = async (bytes: Buffer) => {
    const t = await tenant();
    const o = await order(t);
    const { photo: saved } = await addPhoto(prisma, t, o.id, { bytes, source: "TELEGRAM" });
    const row = await prisma.attachment.findUniqueOrThrow({ where: { id: saved.id } });
    return { row, meta: await sharp(Buffer.from(row.data)).metadata() };
  };

  it.each(["jpeg", "png", "webp"] as const)("una foto %s pequeña llega con metadatos y se guarda sin ellos", async (format) => {
    const bytes = await photo().withExif({ IFD0: { Make: "MiCelular" } })[format]().toBuffer();
    expect((await sharp(bytes).metadata()).exif).toBeDefined();

    const { row, meta } = await stored(bytes);

    expect(meta.exif).toBeUndefined();
    expect(meta.format).toBe(format);
    expect(row.mimeType).toBe(`image/${format}`);
    expect(row.sizeBytes).toBe(row.data.length);
  });

  it("la orientación se aplica antes de quitarla", async () => {
    const bytes = await photo().withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const { meta } = await stored(bytes);
    expect([meta.width, meta.height]).toEqual([200, 400]);
    expect(meta.orientation).toBeUndefined();
  });

  it("sin metadatos se guarda tal cual llegó", async () => {
    const bytes = await photo().jpeg().toBuffer();
    const { row } = await stored(bytes);
    expect(Buffer.from(row.data).equals(bytes)).toBe(true);
  });
});
