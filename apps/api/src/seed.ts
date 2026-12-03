/**
 * Carga inicial.
 *   CETRONIK_PASSWORD=...  npm run seed -w @cetronik/api                  -> negocio real + usuario "cetronik"
 *   DEMO_PASSWORD=...      npm run seed -w @cetronik/api -- --demo        -> además, un negocio DE DEMOSTRACIÓN
 *                                                                            aparte (usuario "demo", con SU PROPIA contraseña)
 *   ... -- --demo --reset-demo                                             -> borra y vuelve a cargar SOLO la demostración
 *                                                                            (y vuelve a fijar la contraseña de "demo")
 *   CETRONIK_PASSWORD=...  npm run seed -w @cetronik/api -- --reset-password -> cambia la contraseña de "cetronik" ya creado
 *
 * Si un usuario ya existe, su contraseña NO se toca salvo con --reset-password ("cetronik") o --reset-demo ("demo");
 * al cambiarla se cierran sus sesiones. CETRONIK_PASSWORD solo hace falta para crear o resetear "cetronik".
 * La demostración no se puede crear con NODE_ENV=production.
 * Los datos de demostración viven en otro negocio y nunca se mezclan con los reales.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword, passwordProblem } from "./auth/password.js";
import { changeStatus, createOrder, setDeposit } from "./services/orders.js";
import { answerQuote, sendQuote } from "./services/quotes.js";
import { recordMessage, sendAgentMessage } from "./services/conversations.js";
import { bogotaDay } from "./services/dashboard.js";

const prisma = new PrismaClient();
const wantsDemo = process.argv.includes("--demo");
if (wantsDemo && process.env.NODE_ENV === "production") {
  console.error("El negocio de demostración no se crea en producción.");
  process.exit(1);
}

/** Crea el negocio y su usuario. La contraseña solo se fija al crear el usuario o con --reset-password. */
async function ensureTenant(name: string, username: string, envVar: "CETRONIK_PASSWORD" | "DEMO_PASSWORD", resetPassword: boolean) {
  const tenant = (await prisma.tenant.findFirst({ where: { name } })) ?? (await prisma.tenant.create({ data: { name } }));
  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing && !resetPassword) {
    if (existing.tenantId !== tenant.id) throw new Error(`El usuario ${username} pertenece a otro negocio`);
    console.log(`Usuario ${username} ya existe; su contraseña no se cambia (usa --reset-password).`);
    return tenant;
  }
  const password = process.env[envVar];
  const problem = password ? passwordProblem(password, username) : `Falta ${envVar}`;
  if (problem) {
    console.error(`${envVar} no sirve para el usuario ${username}: ${problem}.`);
    process.exit(1);
  }
  const passwordHash = await hashPassword(password!);
  await prisma.user.upsert({
    where: { username },
    update: { passwordHash, sessionVersion: { increment: 1 } },
    create: { username, passwordHash, tenantId: tenant.id },
  });
  console.log(existing ? `Contraseña de ${username} cambiada; sus sesiones abiertas se cerraron.` : `Usuario ${username} creado.`);
  return tenant;
}

async function demoData(tenantId: string) {
  if ((await prisma.order.count({ where: { tenantId } })) > 0) {
    console.log("El negocio de demostración ya tiene datos; no se vuelve a cargar.");
    return;
  }
  const people = [
    ["María Fernanda Gómez", "3001234567"],
    ["Carlos Andrés Rojas", "3109876543"],
    ["Luz Marina Pérez", "3205551122"],
    ["Jorge Iván Castro", "3156667788"],
    ["Sandra Milena Ortiz", "3012223344"],
    ["Pedro Antonio Silva", "3187778899"],
  ] as const;
  const devices = [
    ["Lavadora", "Samsung", "No centrifuga"],
    ["Nevera", "LG", "No enfría"],
    ["Televisor", "Sony", "No enciende"],
    ["Licuadora", "Oster", "El motor se recalienta"],
    ["Microondas", "Haceb", "No calienta"],
    ["Lavadora", "Whirlpool", "No desagua"],
    ["Plancha", "Black+Decker", "No genera vapor"],
    ["Nevera", "Mabe", "Hace mucho ruido"],
  ] as const;

  const make = async (i: number, deposit?: { amount: number; paid: boolean }, neededBy?: string) => {
    const [name, phone] = people[i % people.length]!;
    const [type, brand, fault] = devices[i % devices.length]!;
    return createOrder(prisma, { tenantId, customer: { fullName: name, phone }, device: { type, brand, fault }, deposit, neededBy });
  };
  const back = async (orderId: string, days: number) => {
    const d = new Date(Date.now() - days * 86_400_000);
    await prisma.order.update({ where: { id: orderId }, data: { receivedAt: d } });
    await prisma.orderEvent.updateMany({ where: { orderId }, data: { at: d } });
  };

  // Entregados (dan ingresos)
  for (const [i, price, days] of [[0, 120000, 20], [1, 180000, 12], [5, 90000, 9], [3, 60000, 6]] as const) {
    const o = await make(i, i === 1 ? { amount: 50000, paid: true } : undefined);
    await back(o.id, days);
    await sendQuote(prisma, o.id, { laborCost: Math.round(price * 0.6), partsCost: Math.round(price * 0.4) });
    await answerQuote(prisma, o.id, { kind: "APPROVE" });
    await changeStatus(prisma, o.id, "READY", { at: new Date(Date.now() - (days - 3) * 86_400_000) });
    await changeStatus(prisma, o.id, "DELIVERED", { at: new Date(Date.now() - (days - 4) * 86_400_000) });
  }
  // Devuelto sin reparar
  const ret = await make(2);
  await back(ret.id, 8);
  await changeStatus(prisma, ret.id, "RETURN_READY", { returnReason: "No hay repuesto disponible" });
  // En reparación
  const rep = await make(4, { amount: 30000, paid: true });
  // Vencido: se necesitaba ayer (no se puede crear con fecha pasada, así que se retrasa después).
  await prisma.order.update({ where: { id: rep.id }, data: { neededBy: new Date(`${bogotaDay(new Date(Date.now() - 86_400_000))}T00:00:00Z`) } });
  await sendQuote(prisma, rep.id, { laborCost: 50000, partsCost: 45000 });
  await answerQuote(prisma, rep.id, { kind: "APPROVE", payNow: false });
  // Esperando respuesta y negociando
  const q1 = await make(6, undefined, bogotaDay(new Date(Date.now() + 86_400_000)));  // lo necesita mañana
  await sendQuote(prisma, q1.id, { laborCost: 40000, partsCost: 25000 });
  const q2 = await make(7);
  await sendQuote(prisma, q2.id, { laborCost: 130000, partsCost: 90000 });
  await answerQuote(prisma, q2.id, { kind: "WANTS_TO_TALK", message: "Me parece muy caro, ¿me lo deja en 180 mil?" });
  // Recién recibidos, uno con abono pendiente
  await make(3, { amount: 20000, paid: false }, bogotaDay(new Date(Date.now() + 5 * 86_400_000))); // dentro de 5 días
  const rec = await make(1, undefined, bogotaDay(new Date())); // lo necesita para hoy
  await setDeposit(prisma, rec.id, { amount: 25000, paid: true });
  // Listo para retirar
  const ready = await make(5);
  await sendQuote(prisma, ready.id, { laborCost: 55000, partsCost: 20000 });
  await answerQuote(prisma, ready.id, { kind: "APPROVE", payNow: true });
  await changeStatus(prisma, ready.id, "READY");
  // Recordatorios ya vencidos, para ver la pantalla «Recordatorios»: la cotización de q1 lleva días sin respuesta
  // y el equipo devuelto sin reparar cumplió 30 días sin retirarse.
  const firstQuoteReminder = await prisma.reminder.findFirstOrThrow({ where: { orderId: q1.id, kind: "QUOTE_DAILY" }, orderBy: { dueAt: "asc" } });
  await prisma.reminder.update({ where: { id: firstQuoteReminder.id }, data: { dueAt: new Date(Date.now() - 3_600_000) } });
  await prisma.reminder.updateMany({ where: { orderId: ret.id, kind: "PICKUP_30D" }, data: { dueAt: new Date(Date.now() - 86_400_000) } });

  for (const [concept, category, amount, days] of [
    ["Tarjeta de control lavadora", "Repuestos", 45000, 18],
    ["Compresor nevera", "Repuestos", 85000, 11],
    ["Estaño y soldadura", "Insumos", 18000, 10],
    ["Arriendo del local", "Local", 400000, 5],
    ["Servicios públicos", "Local", 95000, 3],
  ] as const) {
    // Se acercan al día de hoy para que "este mes" tenga datos aunque estemos a comienzos de mes.
    const daysAgo = Math.min(days, Math.max(0, new Date(Date.now() - 5 * 3_600_000).getUTCDate() - 1));
    await prisma.expense.create({ data: { tenantId, concept, category, amount, spentAt: new Date(Date.now() - daysAgo * 86_400_000) } });
  }
  // Conversaciones: lo que los clientes escriben por WhatsApp además de los avisos automáticos.
  const chat = async (orderId: string, text: string, opts: { needsHelp?: boolean; reason?: string } = {}) => {
    const o = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { customer: true } });
    return recordMessage(prisma, { tenantId, phone: o.customer.phone, customerId: o.customerId, role: "CUSTOMER", body: text, orderId, needsHelp: opts.needsHelp, escalationReason: opts.reason });
  };
  await chat(q1.id, "Gracias, lo reviso y les confirmo hoy mismo.", { needsHelp: false });
  await chat(ready.id, "Buenas tardes, ¿hasta qué hora atienden hoy?");
  const readyChat = await prisma.conversation.findFirstOrThrow({ where: { tenantId, customerId: (await prisma.order.findUniqueOrThrow({ where: { id: ready.id } })).customerId } });
  await sendAgentMessage(prisma, tenantId, readyChat.id, "Hola, atendemos hasta las 6:00 p. m. Lo esperamos.");
  console.log("Datos de demostración cargados.");
}

/** Borra SOLO los datos del negocio de demostración (nunca del real). */
async function resetDemo(tenantId: string) {
  const orders = { order: { tenantId } };
  await prisma.reminder.deleteMany({ where: orders });
  await prisma.attachment.deleteMany({ where: orders });
  await prisma.payment.deleteMany({ where: orders });
  await prisma.quote.deleteMany({ where: orders });
  await prisma.orderEvent.deleteMany({ where: orders });
  await prisma.message.deleteMany({ where: { OR: [orders, { conversation: { tenantId } }] } });
  await prisma.conversation.deleteMany({ where: { tenantId } });
  await prisma.expense.deleteMany({ where: { tenantId } });
  await prisma.order.deleteMany({ where: { tenantId } });
  await prisma.customer.deleteMany({ where: { tenantId } });
  console.log("Negocio de demostración reiniciado.");
}

const real = await ensureTenant("Cetronik", "cetronik", "CETRONIK_PASSWORD", process.argv.includes("--reset-password"));
console.log(`Negocio "${real.name}" listo. Usuario: cetronik`);
if (wantsDemo) {
  const demo = await ensureTenant("Cetronik (demostración)", "demo", "DEMO_PASSWORD", process.argv.includes("--reset-demo"));
  if (process.argv.includes("--reset-demo")) await resetDemo(demo.id);
  await demoData(demo.id);
  console.log("Usuario de demostración: demo");
}
await prisma.$disconnect();
