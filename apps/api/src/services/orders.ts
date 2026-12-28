import type { Order, Prisma, PrismaClient, ReminderKind } from "@prisma/client";
import { nextAvailableCode } from "../domain/orderCode.js";
import { normalizePhone } from "../domain/phone.js";
import { canTransition, isActive, isAwaitingPickup, type OrderStatus } from "../domain/orderStatus.js";
import { nextBusinessWindow } from "../domain/businessHours.js";
import { pickupReminders, quoteReminderTimes } from "../domain/reminders.js";
import { DomainError, NotFoundError } from "../errors.js";
import { deliveredMessage, readyMessage, receptionMessage, receptionPriceMessage, returnMessage } from "../messages/templates.js";
import { validateNeededBy } from "../domain/urgency.js";
import { bogotaDay } from "./dashboard.js";
import { queueCustomerNotice } from "./conversations.js";
import { recordConsent, type ConsentInput } from "./privacy.js";

export { DomainError };

type Tx = Prisma.TransactionClient;

export interface CreateOrderInput {
  tenantId: string;
  customer: { fullName: string; phone: string };
  device: { type: string; brand?: string; model?: string; fault: string; accessories?: string };
  deliveredBy?: { name: string; phone?: string };
  /** Abono: monto en COP y si ya se recibió. */
  deposit?: { amount: number; paid: boolean };
  /** Urgencia: día límite (AAAA-MM-DD, hora de Colombia). "Para hoy" = la fecha de hoy. */
  neededBy?: string | null;
  /** Autorización de datos (Ley 1581), si se quiere dejar constancia; el portal ya no la pide. Ver docs/PRIVACIDAD.md. */
  consent?: ConsentInput;
  /** Precio que se le da al cliente al recibir el equipo. `accepted`: ya dijo que sí (pasa directo a reparación); si no, queda como cotización esperando su respuesta. */
  price?: { total: number; accepted: boolean };
  /** El portal va a subir fotos enseguida: el aviso espera un momento para llevarlas (services/receptionPhotos.ts). */
  photosComing?: boolean;
  /** Quién lo registró desde el portal (queda en el historial del equipo). */
  actorId?: string;
}

/** Tiempo de sobra para que un celular con mala señal suba las 3 fotos. */
const PHOTOS_GRACE_MS = 2 * 60_000;

const BAD_PHONE = "Celular inválido: 10 dígitos si es de Colombia, o con el código del país (+34…) si es de otro país";

/**
 * Con qué nombres está registrado un celular, del más reciente al más antiguo: al registrar un equipo no se vuelve a
 * preguntar el nombre. Un nombre que quedó sin equipos (se corrigió) no cuenta, y uno que solo cambia en tildes o
 * mayúsculas no se repite.
 */
export async function namesByPhone(prisma: PrismaClient, tenantId: string, input: string): Promise<string[]> {
  const phone = normalizePhone(input);
  if (!phone) return [];
  const orders = await prisma.order.findMany({
    where: { tenantId, customer: { phone, anonymizedAt: null } },
    distinct: ["customerId"],
    orderBy: { receivedAt: "desc" },
    select: { customer: { select: { fullName: true } } },
    take: 20,
  });
  const seen = new Set<string>();
  return orders
    .map((o) => o.customer.fullName)
    .filter((name) => {
      const key = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      // El registro no acepta nombres con números: uno así, de antes, se vuelve a preguntar.
      return !/\d/.test(name) && !seen.has(key) && seen.add(key);
    })
    .slice(0, 5);
}

/** Registra un equipo: un equipo = una orden = un código. Devuelve la orden con su código nuevo. */
export async function createOrder(prisma: PrismaClient, input: CreateOrderInput): Promise<Order> {
  const phone = normalizePhone(input.customer.phone);
  if (!phone) throw new DomainError(BAD_PHONE);
  const fullName = input.customer.fullName.trim().replace(/\s+/g, " ");
  if (!fullName) throw new DomainError("Se necesita el nombre del cliente");
  if (!input.device.type.trim() || !input.device.fault.trim()) {
    throw new DomainError("El tipo de equipo y la falla son obligatorios");
  }
  if (input.price && (!Number.isInteger(input.price.total) || input.price.total <= 0)) {
    throw new DomainError("El precio debe ser un monto entero mayor a cero (COP)");
  }
  if (input.deposit && (!Number.isInteger(input.deposit.amount) || input.deposit.amount <= 0)) {
    throw new DomainError("El abono debe ser un monto entero mayor a cero (COP)");
  }

  if (input.neededBy) {
    const bad = validateNeededBy(input.neededBy, bogotaDay(new Date()));
    if (bad) throw new DomainError(bad);
  }

  return prisma.$transaction(async (tx) => {
    // Un solo registro a la vez por negocio: evita que dos órdenes tomen el mismo código.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.tenantId}))`;

    const customer =
      (await tx.customer.findFirst({ where: { tenantId: input.tenantId, phone, fullName } })) ??
      (await tx.customer.create({ data: { tenantId: input.tenantId, phone, fullName } }));
    if (input.consent) await recordConsent(tx, customer.id, input.consent);

    const last = await tx.order.findFirst({
      where: { tenantId: input.tenantId },
      orderBy: { receivedAt: "desc" },
      select: { code: true },
    });
    const active = await tx.order.findMany({
      where: { tenantId: input.tenantId, status: { notIn: ["DELIVERED", "RECYCLED"] } },
      select: { code: true },
    });
    const busy = new Set(active.map((o) => o.code));
    const code = nextAvailableCode(last?.code ?? null, (c) => busy.has(c));

    const order = await tx.order.create({
      data: {
        tenantId: input.tenantId,
        code,
        customerId: customer.id,
        deviceType: input.device.type.trim(),
        brand: input.device.brand?.trim() || null,
        model: input.device.model?.trim() || null,
        fault: input.device.fault.trim(),
        accessories: input.device.accessories?.trim() || null,
        deliveredByName: input.deliveredBy?.name.trim() || null,
        deliveredByPhone: input.deliveredBy?.phone
          ? (normalizePhone(input.deliveredBy.phone) ?? input.deliveredBy.phone)
          : null,
        neededBy: input.neededBy ? new Date(`${input.neededBy}T00:00:00Z`) : null,
        depositAmount: input.deposit?.amount ?? null,
        depositPaid: input.deposit?.paid ?? false,
        depositPaidAt: input.deposit?.paid ? new Date() : null,
      },
    });
    await tx.orderEvent.create({
      data: { orderId: order.id, type: "CREATED", toStatus: "RECEIVED", note: `Equipo registrado con código ${code}`, actorId: input.actorId },
    });
    if (input.deposit?.paid) {
      await tx.payment.create({ data: { orderId: order.id, kind: "DEPOSIT", amount: input.deposit.amount } });
    }
    const ctx = { customerName: fullName, code, deviceType: order.deviceType, brand: order.brand };
    if (input.price) {
      // El precio se habló en el local: queda como la cotización v1 (por dentro, todo como mano de obra).
      const { total, accepted } = input.price;
      const quote = await tx.quote.create({
        data: { orderId: order.id, version: 1, laborCost: total, partsCost: 0, total, status: accepted ? "APPROVED" : "SENT", answeredAt: accepted ? new Date() : null },
      });
      if (accepted) {
        await tx.order.update({ where: { id: order.id }, data: { finalPrice: total } });
        await transition(tx, order.id, "IN_REPAIR", { note: `Precio acordado al recibir: ${total} COP`, actorId: input.actorId });
      } else {
        await transition(tx, order.id, "QUOTE_SENT", { note: `Cotización v1 al recibir: ${total} COP`, actorId: input.actorId });
        await scheduleQuoteReminders(tx, order.id, quote.sentAt);
      }
    }
    await queueCustomerNotice(tx, {
      tenantId: input.tenantId,
      customerId: customer.id,
      phone,
      orderId: order.id,
      message: input.price ? receptionPriceMessage(ctx, input.price) : receptionMessage(ctx),
      at: input.photosComing ? new Date(Date.now() + PHOTOS_GRACE_MS) : undefined,
    });
    return tx.order.findUniqueOrThrow({ where: { id: order.id } });
  });
}

/** Marca el abono como recibido o pendiente, o cambia su monto, en cualquier etapa. */
export async function setDeposit(
  prisma: PrismaClient,
  orderId: string,
  change: { amount?: number; paid?: boolean },
  actorId?: string,
): Promise<Order> {
  return prisma.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const order = await getOrThrow(tx, orderId);
    if (!isActive(order.status)) throw new DomainError(`La orden ${order.code} ya está cerrada; el abono no se puede cambiar`);
    const amount = change.amount ?? order.depositAmount;
    if (amount === null || amount === undefined) {
      throw new DomainError("Esta orden no tiene un abono registrado; indica el monto");
    }
    if (!Number.isInteger(amount) || amount <= 0) throw new DomainError("El abono debe ser un monto entero mayor a cero (COP)");
    const paid = change.paid ?? order.depositPaid;
    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        depositAmount: amount,
        depositPaid: paid,
        depositPaidAt: paid ? (order.depositPaid ? order.depositPaidAt : new Date()) : null,
      },
    });
    // El dinero registrado debe coincidir siempre con el abono: se crea al recibirlo,
    // se corrige si cambia el monto y se retira si vuelve a quedar pendiente.
    if (paid && !order.depositPaid) {
      await tx.payment.create({ data: { orderId, kind: "DEPOSIT", amount } });
    } else if (paid && order.depositPaid && amount !== order.depositAmount) {
      await tx.payment.updateMany({ where: { orderId, kind: "DEPOSIT" }, data: { amount } });
    } else if (!paid && order.depositPaid) {
      await tx.payment.deleteMany({ where: { orderId, kind: "DEPOSIT" } });
    }
    await tx.orderEvent.create({
      data: { orderId, type: "DEPOSIT_CHANGE", note: `Abono ${amount} COP: ${paid ? "recibido" : "pendiente"}`, actorId },
    });
    return updated;
  });
}

/**
 * La reparación ya se pagó antes: se salta la cotización. El equipo pasa directo a reparación con ese valor como precio
 * acordado y el pago registrado, así al entregar no queda saldo. No se le avisa al cliente.
 * Sirve desde la revisión o con una cotización enviada que ya no aplica (queda reemplazada).
 */
export async function markPaidInAdvance(prisma: PrismaClient, orderId: string, input: { amount: number; actorId?: string }): Promise<Order> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new DomainError("El valor pagado debe ser un monto entero mayor a cero (COP)");
  return prisma.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const order = await getOrThrow(tx, orderId);
    if (order.status !== "RECEIVED" && order.status !== "QUOTE_SENT") {
      throw new DomainError(`La orden ${order.code} ya pasó de la etapa de cotización`);
    }
    const paid = (await tx.payment.aggregate({ where: { orderId }, _sum: { amount: true } }))._sum.amount ?? 0;
    if (paid > input.amount) throw new DomainError(`Ya hay ${paid} COP cobrados, más que el valor indicado (${input.amount})`);
    // Un abono que seguía pendiente queda cubierto por este pago.
    const pendingDeposit = order.depositAmount !== null && !order.depositPaid;
    await tx.order.update({
      where: { id: orderId },
      data: { finalPrice: input.amount, payNow: true, ...(pendingDeposit ? { depositAmount: null, depositPaidAt: null } : {}) },
    });
    if (input.amount > paid) await tx.payment.create({ data: { orderId, kind: "DEPOSIT", amount: input.amount - paid } });
    await tx.quote.updateMany({ where: { orderId, status: "SENT" }, data: { status: "SUPERSEDED" } });
    return transition(tx, orderId, "IN_REPAIR", { note: `Reparación pagada por adelantado (${input.amount} COP): no se cotizó`, actorId: input.actorId });
  });
}

export interface UpdateOrderInput {
  deviceType?: string;
  brand?: string | null;
  model?: string | null;
  fault?: string;
  accessories?: string | null;
  customerName?: string;
  customerPhone?: string;
  deliveredByName?: string | null;
  deliveredByPhone?: string | null;
}

const FIELD_LABEL: Record<string, string> = {
  deviceType: "tipo",
  brand: "marca",
  model: "modelo",
  fault: "falla",
  accessories: "accesorios",
  customerName: "nombre del cliente",
  customerPhone: "celular del cliente",
  deliveredByName: "quién lo entregó",
  deliveredByPhone: "celular de quien lo entregó",
};

const clean = (v: string | null | undefined): string | null => (v == null ? null : v.trim().replace(/\s+/g, " ") || null);

/**
 * Corrige los datos de un equipo (tipo, marca, modelo, falla, accesorios), del cliente o de quien lo entregó.
 * Solo equipos en el taller. Si cambia el cliente se enlaza al cliente nuevo (se crea si no existe) y los avisos
 * que aún no salieron pasan al chat del celular nuevo. Deja una nota en el historial con lo que cambió.
 */
export async function updateOrder(prisma: PrismaClient, orderId: string, input: UpdateOrderInput, actorId?: string): Promise<Order> {
  return prisma.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { customer: true } });
    if (!order) throw new NotFoundError("Orden no encontrada");
    if (!isActive(order.status)) throw new DomainError(`La orden ${order.code} ya está cerrada; no se puede editar`);

    const data: Prisma.OrderUpdateInput = {};
    const changed: string[] = [];
    const set = <K extends keyof UpdateOrderInput>(key: K, current: string | null, next: string | null, write: () => void) => {
      if (input[key] === undefined || next === current) return;
      write();
      changed.push(FIELD_LABEL[key]!);
    };

    if (input.deviceType !== undefined) {
      const v = clean(input.deviceType);
      if (!v) throw new DomainError("El tipo de equipo es obligatorio");
      set("deviceType", order.deviceType, v, () => (data.deviceType = v));
    }
    if (input.fault !== undefined) {
      const v = clean(input.fault);
      if (!v) throw new DomainError("La falla es obligatoria");
      set("fault", order.fault, v, () => (data.fault = v));
    }
    set("brand", order.brand, clean(input.brand), () => (data.brand = clean(input.brand)));
    set("model", order.model, clean(input.model), () => (data.model = clean(input.model)));
    set("accessories", order.accessories, clean(input.accessories), () => (data.accessories = clean(input.accessories)));
    set("deliveredByName", order.deliveredByName, clean(input.deliveredByName), () => (data.deliveredByName = clean(input.deliveredByName)));
    if (input.deliveredByPhone !== undefined) {
      const raw = clean(input.deliveredByPhone);
      const v = raw ? normalizePhone(raw) : null;
      if (raw && !v) throw new DomainError("Celular de quien entregó inválido: 10 dígitos si es de Colombia, o con el código del país (+34…) si es de otro país");
      set("deliveredByPhone", order.deliveredByPhone, v, () => (data.deliveredByPhone = v));
    }

    // Cliente: nombre y celular se validan igual que al registrar.
    const wantsCustomer = input.customerName !== undefined || input.customerPhone !== undefined;
    let movedTo: { customerId: string; phone: string } | null = null;
    if (wantsCustomer) {
      const fullName = clean(input.customerName ?? order.customer.fullName)!;
      if (!fullName) throw new DomainError("Se necesita el nombre del cliente");
      const phone = input.customerPhone !== undefined ? normalizePhone(input.customerPhone) : order.customer.phone;
      if (!phone) throw new DomainError(BAD_PHONE);
      if (fullName !== order.customer.fullName || phone !== order.customer.phone) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${order.tenantId}))`;
        const customer =
          (await tx.customer.findFirst({ where: { tenantId: order.tenantId, phone, fullName } })) ??
          (await tx.customer.create({ data: { tenantId: order.tenantId, phone, fullName } }));
        data.customer = { connect: { id: customer.id } };
        if (fullName !== order.customer.fullName) changed.push(FIELD_LABEL.customerName!);
        if (phone !== order.customer.phone) {
          changed.push(FIELD_LABEL.customerPhone!);
          movedTo = { customerId: customer.id, phone };
        }
      }
    }

    if (changed.length === 0) return order; // nada cambió: no se ensucia el historial

    const updated = await tx.order.update({ where: { id: orderId }, data });
    if (movedTo) {
      // Lo que aún no salió debe llegarle al celular correcto.
      const conversation = await tx.conversation.upsert({
        where: { tenantId_phone: { tenantId: order.tenantId, phone: movedTo.phone } },
        update: {},
        create: { tenantId: order.tenantId, phone: movedTo.phone, customerId: movedTo.customerId },
      });
      await tx.message.updateMany({
        where: { orderId, direction: "OUT", status: { in: ["QUEUED", "HELD"] } },
        data: { conversationId: conversation.id },
      });
      // Si nadie está atendiendo el chat nuevo, lo retenido en el anterior ya no tiene quién lo libere.
      if (!conversation.botPaused) {
        await tx.message.updateMany({
          where: { orderId, direction: "OUT", status: "HELD" },
          data: { status: "QUEUED", scheduledAt: nextBusinessWindow(new Date()) },
        });
      }
    }
    await tx.orderEvent.create({ data: { orderId, type: "EDITED", note: `Se corrigió: ${changed.join(", ")}`, actorId } });
    return updated;
  });
}

/** Pone, cambia o quita la fecha límite de un equipo. `null` = ya no es urgente. */
export async function setNeededBy(prisma: PrismaClient, orderId: string, day: string | null, actorId?: string): Promise<Order> {
  if (day) {
    const bad = validateNeededBy(day, bogotaDay(new Date()));
    if (bad) throw new DomainError(bad);
  }
  return prisma.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundError("Orden no encontrada");
    if (!isActive(order.status)) throw new DomainError(`La orden ${order.code} ya está cerrada`);
    const updated = await tx.order.update({ where: { id: orderId }, data: { neededBy: day ? new Date(`${day}T00:00:00Z`) : null } });
    await tx.orderEvent.create({
      data: { orderId, type: "URGENCY_CHANGE", note: day ? `Se necesita para el ${day}` : "Se quitó la fecha límite", actorId },
    });
    return updated;
  });
}

export interface ChangeStatusOptions {
  note?: string;
  returnReason?: string;
  /** La devolución es porque el cliente rechazó la cotización (cambia el texto del aviso). */
  rejected?: boolean;
  at?: Date;
  /** Usuario del portal que hizo el cambio (sin valor: el sistema). */
  actorId?: string;
}

/** Cambia el estado validando la máquina de estados y gestiona los recordatorios asociados. */
export async function changeStatus(
  prisma: PrismaClient,
  orderId: string,
  to: OrderStatus,
  opts: ChangeStatusOptions = {},
): Promise<Order> {
  return prisma.$transaction((tx) => transition(tx, orderId, to, opts));
}

/**
 * Bloquea el equipo hasta que termine la transacción: dos acciones a la vez (un doble toque, dos pestañas del portal) se
 * aplican una tras otra y la segunda ve lo que dejó la primera. Sin esto podían cobrar o avisar dos veces.
 * «NO KEY» no estorba a los registros que solo apuntan al equipo (mensajes, historial).
 */
export async function lockOrder(tx: Tx, orderId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR NO KEY UPDATE`;
}

async function getOrThrow(tx: Tx, orderId: string): Promise<Order> {
  const order = await tx.order.findUnique({ where: { id: orderId } });
  if (!order) throw new NotFoundError("Orden no encontrada");
  return order;
}

export async function transition(tx: Tx, orderId: string, to: OrderStatus, opts: ChangeStatusOptions = {}): Promise<Order> {
  await lockOrder(tx, orderId);
  const order = await getOrThrow(tx, orderId);
  const from = order.status;
  if (!canTransition(from, to)) {
    throw new DomainError(`No se puede pasar la orden ${order.code} de ${from} a ${to}`);
  }
  const now = opts.at ?? new Date();
  const data: Prisma.OrderUpdateInput = { status: to };

  if (isAwaitingPickup(to)) {
    data.finishedAt = now;
    if (to === "RETURN_READY") {
      data.returnReason = opts.returnReason ?? order.returnReason ?? null;
      // Sin reparar no hay precio que cobrar, aunque se hubiera aceptado uno. Lo cotizado queda en el historial.
      data.finalPrice = null;
      data.payNow = null;
    }
  }
  if (to === "DELIVERED") data.deliveredAt = now;
  if (to === "RECYCLED") data.recycledAt = now;

  const updated = await tx.order.update({ where: { id: orderId }, data });
  await tx.orderEvent.create({
    data: { orderId, type: "STATUS_CHANGE", fromStatus: from, toStatus: to, note: opts.note ?? null, actorId: opts.actorId },
  });

  // Al entregar un equipo reparado se cobra el saldo: precio acordado menos lo ya pagado (abono).
  // Uno devuelto sin reparar no genera ingreso (la revisión tampoco se cobra).
  if (to === "DELIVERED" && from === "READY" && order.finalPrice) {
    const paid = await tx.payment.aggregate({ where: { orderId }, _sum: { amount: true } });
    const balance = order.finalPrice - (paid._sum.amount ?? 0);
    if (balance > 0) await tx.payment.create({ data: { orderId, kind: "BALANCE", amount: balance, paidAt: now } });
  }

  // Avisos al cliente. La reparación (IN_REPAIR) no genera ninguno.
  if (to === "RETURN_READY" || to === "READY" || to === "DELIVERED") {
    const customer = await tx.customer.findUniqueOrThrow({ where: { id: order.customerId } });
    const ctx = { customerName: customer.fullName, code: order.code, deviceType: order.deviceType, brand: order.brand };
    let message;
    if (to === "RETURN_READY") message = returnMessage(ctx, opts.rejected ?? false, data.returnReason as string | null | undefined);
    else if (to === "READY") {
      const paid = await tx.payment.aggregate({ where: { orderId }, _sum: { amount: true } });
      message = readyMessage(ctx, Math.max(0, (order.finalPrice ?? 0) - (paid._sum.amount ?? 0)));
    } else message = deliveredMessage(ctx);
    await queueCustomerNotice(tx, { tenantId: order.tenantId, customerId: customer.id, phone: customer.phone, orderId, message, at: now });
  }

  // Al salir de la espera de cotización se cancelan sus recordatorios; lo mismo con los de retiro al cerrar.
  if (from === "QUOTE_SENT") {
    await cancelReminders(tx, orderId, ["QUOTE_DAILY"]);
    await withdrawReminderNotices(tx, orderId, ["QUOTE_DAILY"]);
    // El chat deja de pedir ayuda por la respuesta a la cotización: ya se atendió desde el equipo.
    await tx.conversation.updateMany({
      where: { tenantId: order.tenantId, escalationReason: { in: [quoteAnswerReason("APPROVED", order.code), quoteAnswerReason("REJECTED", order.code)] } },
      data: { needsHelp: false, escalationReason: null },
    });
  }
  if (isAwaitingPickup(to)) {
    await tx.reminder.createMany({
      data: pickupReminders(now).map((r) => ({ orderId, kind: r.kind, dueAt: r.at })),
    });
  }
  if (isAwaitingPickup(from) && !isAwaitingPickup(to)) {
    await cancelReminders(tx, orderId, ["PICKUP_DAILY", "PICKUP_30D", "PICKUP_FINAL_60D", "AUTO_RECYCLE"]);
    await withdrawReminderNotices(tx, orderId, ["PICKUP_DAILY", "PICKUP_30D", "PICKUP_FINAL_60D"]);
  }
  return updated;
}

/** Lo que dice el aviso del chat cuando el cliente responde la cotización por WhatsApp. */
export function quoteAnswerReason(answer: "APPROVED" | "REJECTED", code: string): string {
  return answer === "APPROVED" ? `Aprobó la cotización de ${code}: falta el pago` : `Rechazó la cotización de ${code}: falta responderle`;
}

export async function cancelReminders(tx: Tx, orderId: string, kinds: ReminderKind[]) {
  await tx.reminder.updateMany({
    where: { orderId, kind: { in: kinds }, sentAt: null, cancelledAt: null },
    data: { cancelledAt: new Date() },
  });
}

/**
 * Un recordatorio puede haberse puesto en cola (o retenido) y no haber salido todavía. Si el equipo ya cambió de etapa,
 * ese aviso no se envía: ni «pasa a recogerlo» a quien ya lo recogió, ni al devolver un chat al sistema.
 */
export async function withdrawReminderNotices(tx: Tx, orderId: string, kinds: ReminderKind[]) {
  const waiting = await tx.reminder.findMany({
    where: { orderId, kind: { in: kinds }, resolvedAt: null, message: { status: { in: ["QUEUED", "HELD"] } } },
    select: { id: true, messageId: true },
  });
  if (!waiting.length) return;
  await tx.message.updateMany({ where: { id: { in: waiting.map((r) => r.messageId!) } }, data: { status: "CANCELLED" } });
  await tx.reminder.updateMany({ where: { id: { in: waiting.map((r) => r.id) } }, data: { sentAt: null, cancelledAt: new Date() } });
}

export async function scheduleQuoteReminders(tx: Tx, orderId: string, sentAt: Date) {
  await tx.reminder.createMany({
    data: quoteReminderTimes(sentAt).map((dueAt) => ({ orderId, kind: "QUOTE_DAILY" as const, dueAt })),
  });
}
