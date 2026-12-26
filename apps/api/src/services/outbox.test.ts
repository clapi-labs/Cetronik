import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { countOutbox, discardOutbox, listOutbox, markSent, restoreOutbox } from "./outbox.js";
import { createOrder } from "./orders.js";

const prisma = new PrismaClient();
const suffix = Date.now().toString(36);
let tenantId: string;
let otherId: string;
let userId: string;

beforeAll(async () => {
  tenantId = (await prisma.tenant.create({ data: { name: `outbox-${suffix}` } })).id;
  otherId = (await prisma.tenant.create({ data: { name: `outbox-otro-${suffix}` } })).id;
  userId = (await prisma.user.create({ data: { tenantId, username: `outbox-${suffix}`, passwordHash: "x", role: "OWNER" } })).id;
});
afterAll(async () => {
  await prisma.$disconnect();
});

const register = (phone: string) => createOrder(prisma, { tenantId, customer: { fullName: "Laura Pérez", phone }, device: { type: "Licuadora", fault: "No prende" } });

describe("«Por enviar»", () => {
  it("lista el aviso con el celular y el texto, solo al negocio que es", async () => {
    const o = await register("3001110001");
    const { pending } = await listOutbox(prisma, tenantId, { orderId: o.id });
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ phone: "+573001110001", name: "Laura Pérez", photo: false, order: { code: o.code } });
    expect(pending[0]!.text).toContain(o.code);
    expect((await listOutbox(prisma, otherId)).pending).toHaveLength(0);
    await expect(markSent(prisma, otherId, pending[0]!.id, userId)).rejects.toThrow("ya no está por enviar");
  });

  it("al enviarlo sale de la lista, se puede devolver y tocar dos veces no falla", async () => {
    const o = await register("3001110002");
    const id = (await listOutbox(prisma, tenantId, { orderId: o.id })).pending[0]!.id;
    const before = await countOutbox(prisma, tenantId);
    await markSent(prisma, tenantId, id, userId);
    await markSent(prisma, tenantId, id, userId);
    expect(await countOutbox(prisma, tenantId)).toBe(before - 1);
    const after = await listOutbox(prisma, tenantId, { orderId: o.id });
    expect(after.pending).toHaveLength(0);
    expect(after.sent.map((m) => m.id)).toEqual([id]);
    await restoreOutbox(prisma, tenantId, id);
    expect((await listOutbox(prisma, tenantId, { orderId: o.id })).pending).toHaveLength(1);
  });

  it("«No enviar» lo quita y ya no se puede marcar como enviado", async () => {
    const o = await register("3001110003");
    const id = (await listOutbox(prisma, tenantId, { orderId: o.id })).pending[0]!.id;
    await discardOutbox(prisma, tenantId, id);
    expect((await listOutbox(prisma, tenantId, { orderId: o.id })).pending).toHaveLength(0);
    await expect(markSent(prisma, tenantId, id, userId)).rejects.toThrow("ya no está por enviar");
    await expect(restoreOutbox(prisma, tenantId, id)).rejects.toThrow();
  });
});
