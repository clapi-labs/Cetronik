export type Status = "RECEIVED" | "QUOTE_SENT" | "IN_REPAIR" | "RETURN_READY" | "READY" | "DELIVERED" | "RECYCLED";

export type Urgency = "OVERDUE" | "TODAY" | "SOON" | "SCHEDULED";

export interface OrderSummary {
  id: string;
  code: string;
  status: Status;
  deviceType: string;
  brand: string | null;
  model: string | null;
  fault: string;
  customerName: string;
  customerPhone: string;
  depositAmount: number | null;
  depositPaid: boolean;
  finalPrice: number | null;
  /** El precio que se le dio al cliente y falta que acepte (solo con la cotización enviada). */
  pendingPrice: number | null;
  quoteAnswer: "APPROVED" | "REJECTED" | null;
  receivedAt: string;
  finishedAt: string | null;
  /** Día límite "AAAA-MM-DD" en que el cliente necesita el equipo. */
  neededBy: string | null;
  urgency: Urgency | null;
  /** Cuántas fotos tiene el equipo y el id de la primera (miniatura en la lista). */
  photoCount: number;
  coverPhotoId: string | null;
}

export interface OrderPhoto {
  id: string;
  mimeType: string;
  sizeBytes: number;
  caption: string | null;
  /** Las fotos nuevas siempre son PORTAL; TELEGRAM queda en las que llegaron por el bot, que ya no existe. */
  source: "TELEGRAM" | "PORTAL";
  createdAt: string;
}

export interface OrderDetail {
  reminders: ReminderItem[];
  outbox: OutboxItem[];
  id: string;
  code: string;
  status: Status;
  deviceType: string;
  brand: string | null;
  model: string | null;
  fault: string;
  accessories: string | null;
  receivedAt: string;
  neededBy: string | null;
  urgency: Urgency | null;
  finishedAt: string | null;
  deliveredAt: string | null;
  recycledAt: string | null;
  returnReason: string | null;
  deliveredByName: string | null;
  deliveredByPhone: string | null;
  depositAmount: number | null;
  depositPaid: boolean;
  finalPrice: number | null;
  payNow: boolean | null;
  customer: { fullName: string; phone: string };
  quotes: { id: string; version: number; laborCost: number; partsCost: number; total: number; notes: string | null; status: string; clientNote: string | null; sentAt: string }[];
  events: { id: string; type: string; fromStatus: Status | null; toStatus: Status | null; note: string | null; at: string; actor: Who | null }[];
  payments: { id: string; kind: "DEPOSIT" | "BALANCE"; amount: number; paidAt: string }[];
  photos: OrderPhoto[];
  /** Lo gastado en el equipo (repuestos y demás): interno, el cliente nunca lo ve. */
  costs: { id: string; concept: string; amount: number; spentAt: string }[];
  costTotal: number;
}

export interface Dashboard {
  range: { from: string; to: string };
  income: { total: number; deposits: number; balances: number };
  expenses: { total: number; byCategory: { category: string; total: number }[] };
  profit: number;
  repairs: {
    price: number;
    costs: number;
    profit: number;
    withoutCosts: number;
    items: { id: string; code: string; deviceType: string; brand: string | null; price: number; costs: number; profit: number; returned: boolean }[];
  };
  repaired: { count: number; byType: { type: string; count: number }[] };
  returned: { count: number };
  delivered: { count: number };
  received: { count: number };
  averageRepairDays: number | null;
  current: { byStatus: Record<string, number>; awaitingPickup: number; pendingDepositsAmount: number; pendingDepositsCount: number };
  daily: { day: string; income: number; expenses: number }[];
}

export interface Expense {
  id: string;
  concept: string;
  category: string | null;
  amount: number;
  spentAt: string;
  orderId: string | null;
  orderCode: string | null;
}

export type MessageRole = "CUSTOMER" | "BOT" | "AGENT";

export interface ConversationItem {
  id: string;
  phone: string;
  name: string | null;
  /** Todas las personas registradas con ese celular. */
  names: string[];
  lastText: string;
  lastRole: MessageRole;
  lastMessageAt: string;
  needsHelp: boolean;
  botPaused: boolean;
  escalationReason: string | null;
  /** Mensajes del cliente sin leer. */
  unread: number;
  orderCodes: string[];
  /** Respondió una cotización y el equipo aún no avanza. */
  quoteAnswer: { status: "APPROVED" | "REJECTED"; orderId: string; code: string } | null;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  status: string;
  template: string | null;
  orderCode: string | null;
  /** Quién lo escribió desde el portal (mensajes de una persona del taller). */
  by: string | null;
  /** Qué trae además del texto; null = solo texto. */
  kind: "image" | "video" | "audio" | "voice" | "document" | "sticker" | "location" | null;
  fileName: string | null;
  /** Sitio de un mensaje de ubicación (la del local, mandada desde Chats). */
  location: { name: string; address: string; latitude: number; longitude: number } | null;
  /** El archivo (null si todavía se está bajando de WhatsApp). */
  media: { id: string; mimeType: string; sizeBytes: number } | null;
  mediaFailed: boolean;
  /** Cómo se resume en la lista y al responderlo. */
  preview: string;
  replyTo: { id: string; role: MessageRole; text: string } | null;
  reactionIn: string | null;
  reactionOut: string | null;
  canReact: boolean;
  createdAt: string;
  scheduledAt: string;
}

export interface ThreadResponse {
  conversation: { id: string; phone: string; needsHelp: boolean; botPaused: boolean; escalationReason: string | null; customer: { fullName: string } | null } | null;
  messages: ChatMessage[];
  hasOlder: boolean;
  /** Hasta cuándo deja WhatsApp escribirle (24 h desde su último mensaje); null si nunca ha escrito. */
  openUntil: string | null;
}

export type ReminderKind = "QUOTE_DAILY" | "PICKUP_DAILY" | "PICKUP_30D" | "PICKUP_FINAL_60D" | "AUTO_RECYCLE";
export type ReminderView = "next" | "sent";
/** Lo que necesita a una persona: confirmar el reciclaje, un aviso retenido (chat en atención) o uno que no se pudo entregar. */
export type ReminderNeed = "RECYCLE" | "HELD" | "FAILED";

export interface ReminderItem {
  id: string;
  kind: ReminderKind;
  state: "SCHEDULED" | "NEEDS" | "SENT" | "CANCELLED";
  need: ReminderNeed | null;
  dueAt: string;
  sentAt: string | null;
  cancelledAt: string | null;
  resolvedAt: string | null;
  step: { n: number; of: number } | null;
  /** El texto que le llega (o le llegará) al cliente. */
  text: string | null;
  message: { id: string; status: string; scheduledAt: string; sentAt: string | null } | null;
  order: { id: string; code: string; status: Status; deviceType: string; brand: string | null; amount: number | null };
  customer: { fullName: string; phone: string };
}

export interface RemindersResponse {
  counts: { today: number; needs: number; sentWeek: number };
  items: ReminderItem[];
}

// ---------- Almacén (venta de productos): cuentas aparte de las reparaciones ----------
export type PaymentMethod = "CASH" | "TRANSFER" | "CARD" | "OTHER";

export interface Product {
  id: string;
  code: string;
  name: string;
  category: string | null;
  description: string | null;
  price: number;
  cost: number;
  stock: number;
  minStock: number;
  active: boolean;
  lowStock: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  kind: "INITIAL" | "PURCHASE" | "SALE" | "VOID" | "ADJUSTMENT";
  quantity: number;
  stockAfter: number;
  unitCost: number | null;
  note: string | null;
  at: string;
  sale: { number: number } | null;
  actor: Who | null;
}

export interface SaleItem {
  id: string;
  productId: string;
  code: string;
  name: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
}

export interface Sale {
  id: string;
  number: number;
  soldAt: string;
  paymentMethod: PaymentMethod;
  total: number;
  totalCost: number;
  note: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  items: SaleItem[];
  soldBy: Who | null;
  voidedBy: Who | null;
}

export interface StoreReport {
  range: { from: string; to: string };
  sales: { count: number; units: number; revenue: number; cost: number; profit: number; margin: number | null };
  voided: { count: number; total: number };
  byProduct: { productId: string; code: string; name: string; units: number; revenue: number; cost: number; profit: number }[];
  byPaymentMethod: { method: PaymentMethod; count: number; total: number }[];
  daily: { day: string; revenue: number; profit: number }[];
  inventory: { products: number; units: number; valueAtCost: number; valueAtPrice: number; lowStock: number };
}

// ---------- Usuarios y roles (#30) ----------

export type Role = "OWNER" | "DEV";

/** Quien hizo algo desde el portal (historial del equipo, ventas, inventario). */
export interface Who {
  name: string | null;
  username: string;
}

export interface Me {
  username: string;
  name: string;
  role: Role;
  business: string;
  /** "manual": los avisos los envía una persona desde «Por enviar»; "api": los envía el sistema y se atiende en Chats. */
  whatsapp: "manual" | "api";
}

/** Un aviso que una persona envía desde su WhatsApp. */
export interface OutboxItem {
  id: string;
  text: string;
  phone: string;
  name: string | null;
  photo: boolean;
  createdAt: string;
  sentAt: string | null;
  order: { id: string; code: string; deviceType: string; brand: string | null } | null;
}

export interface OutboxResponse {
  pending: OutboxItem[];
  /** Los enviados a mano en las últimas 24 horas. */
  sent: OutboxItem[];
}

export interface PortalUser {
  id: string;
  username: string;
  name: string;
  role: Role;
  active: boolean;
  createdAt: string;
  lastSeenAt: string | null;
}

/** Un arreglo de la lista de precios del taller. `depositPct`: abono que se pide antes (50 = la mitad). */
export interface PriceItem {
  id: string;
  device: string;
  service: string;
  price: number;
  depositPct: number | null;
  updatedAt: string;
}

/** Salud del sistema (solo el desarrollador). */
export interface SystemHealth {
  checkedAt: string;
  database: { up: boolean; sizeBytes: number };
  server: { uptimeSeconds: number; memoryBytes: number };
  whatsapp: { configured: boolean; lastReceivedAt: string | null; lastSentAt: string | null; stuck: number; failed24h: number };
}

/** Consumo y costos del mes (solo el desarrollador). */
export interface SystemUsage {
  month: string;
  messages: { sent: number; templates: number; free: number; received: number; byTemplate: { name: string; count: number }[] };
  storageBytes: number;
  rates: { templateCost: number | null; serverMonthlyCost: number | null };
  costs: { whatsapp: number | null; server: number | null; total: number };
}
