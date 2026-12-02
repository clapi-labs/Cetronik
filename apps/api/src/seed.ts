/**
 * Carga inicial.
 *   CETRONIK_PASSWORD=...  npm run seed -w @cetronik/api            -> negocio real + usuario "cetronik"
 *   CETRONIK_PASSWORD=...  npm run seed -w @cetronik/api -- --demo  -> además, un negocio DE DEMOSTRACIÓN
 *                                                                      aparte (usuario "demo", misma contraseña)
 * Los datos de demostración viven en otro negocio y nunca se mezclan con los reales.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "./auth/password.js";
import { changeStatus, createOrder, setDeposit } from "./services/orders.js";
import { answerQuote, sendQuote } from "./services/quotes.js";

const prisma = new PrismaClient();
const password = process.env.CETRONIK_PASSWORD;
if (!password || password.length < 10) {
  console.error("Define CETRONIK_PASSWORD con al menos 10 caracteres.");
  process.exit(1);
}

async function ensureTenant(name: string, username: string) {
  const tenant = (await prisma.tenant.findFirst({ where: { name } })) ?? (await prisma.tenant.create({ data: { name } }));
  const passwordHash = await hashPassword(password!);
  await prisma.user.upsert({
    where: { username },
    update: { passwordHash, tenantId: tenant.id },
    create: { username, passwordHash, tenantId: tenant.id },
  });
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

  const make = async (i: number, deposit?: { amount: number; paid: boolean }) => {
    const [name, phone] = people[i % people.length]!;
    const [type, brand, fault] = devices[i % devices.length]!;
    return createOrder(prisma, { tenantId, customer: { fullName: name, phone }, device: { type, brand, fault }, deposit });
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
  await sendQuote(prisma, rep.id, { laborCost: 50000, partsCost: 45000 });
  await answerQuote(prisma, rep.id, { kind: "APPROVE", payNow: false });
  // Esperando respuesta y negociando
  const q1 = await make(6);
  await sendQuote(prisma, q1.id, { laborCost: 40000, partsCost: 25000 });
  const q2 = await make(7);
  await sendQuote(prisma, q2.id, { laborCost: 130000, partsCost: 90000 });
  await answerQuote(prisma, q2.id, { kind: "COUNTER", message: "Me parece muy caro, ¿me lo deja en 180 mil?" });
  // Recién recibidos, uno con abono pendiente
  await make(3, { amount: 20000, paid: false });
  const rec = await make(1);
  await setDeposit(prisma, rec.id, { amount: 25000, paid: true });
  // Listo para retirar
  const ready = await make(5);
  await sendQuote(prisma, ready.id, { laborCost: 55000, partsCost: 20000 });
  await answerQuote(prisma, ready.id, { kind: "APPROVE", payNow: true });
  await changeStatus(prisma, ready.id, "READY");

  for (const [concept, category, amount, days] of [
    ["Tarjeta de control lavadora", "Repuestos", 45000, 18],
    ["Compresor nevera", "Repuestos", 85000, 11],
    ["Estaño y soldadura", "Insumos", 18000, 10],
    ["Arriendo del local", "Local", 400000, 5],
    ["Servicios públicos", "Local", 95000, 3],
  ] as const) {
    await prisma.expense.create({ data: { tenantId, concept, category, amount, spentAt: new Date(Date.now() - days * 86_400_000) } });
  }
  console.log("Datos de demostración cargados.");
}

const real = await ensureTenant("Cetronik", "cetronik");
console.log(`Negocio "${real.name}" listo. Usuario: cetronik`);
if (process.argv.includes("--demo")) {
  const demo = await ensureTenant("Cetronik (demostración)", "demo");
  await demoData(demo.id);
  console.log("Usuario de demostración: demo");
}
await prisma.$disconnect();
