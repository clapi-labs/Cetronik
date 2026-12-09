import type { PrismaClient } from "@prisma/client";
import { bogotaDay } from "./dashboard.js";
import { DIGEST_HOUR } from "./digest.js";

/** ¿Responde la base de datos? Una consulta mínima con tope de tiempo: una base colgada también cuenta como caída. */
export async function dbIsUp(prisma: PrismaClient, timeoutMs = 2_000): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("tiempo agotado")), timeoutMs);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Una hora después de la hora del resumen ya debió haber salido: si no, algo falló. */
const DIGEST_GRACE_HOURS = 2;
const bogotaHour = (d: Date) => Number(new Date(d.getTime() - 5 * 3_600_000).toISOString().slice(11, 13));

/**
 * Vigilante: avisa a quien administra (no a Daniel) cuando la base cae o se recupera, y cuando el resumen de la mañana
 * no salió. Solo avisa al cambiar de estado (o una vez por día en el caso del resumen), para no llenar el chat.
 * Los avisos nunca llevan datos de clientes: solo qué servicio falló.
 */
export class Watchdog {
  private dbDown = false;
  private failures = 0;
  private digestAlertDay: string | null = null;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly alert: (message: string) => Promise<void>,
    private readonly opts: { failuresBeforeAlert?: number } = {},
  ) {}

  /** Se llama cada minuto. Devuelve si la base respondió. */
  async check(now = new Date()): Promise<boolean> {
    const up = await dbIsUp(this.prisma);
    if (!up) {
      this.failures += 1;
      if (!this.dbDown && this.failures >= (this.opts.failuresBeforeAlert ?? 2)) {
        this.dbDown = true;
        await this.send("🔴 Cetronik: la base de datos no responde. El portal y el bot no pueden trabajar.");
      }
      return false;
    }
    this.failures = 0;
    if (this.dbDown) {
      this.dbDown = false;
      await this.send("🟢 Cetronik: la base de datos volvió a responder.");
    }
    await this.checkDigest(now);
    return true;
  }

  private async checkDigest(now: Date) {
    const today = bogotaDay(now);
    if (this.digestAlertDay === today || bogotaHour(now) < DIGEST_HOUR + DIGEST_GRACE_HOURS) return;
    // Un negocio con chats autorizados y sin resumen de hoy: o falló el envío o el bot está caído.
    const pending = await this.prisma.tenant.count({
      where: { telegramChatIds: { isEmpty: false }, OR: [{ lastDigestDay: null }, { lastDigestDay: { not: today } }] },
    });
    if (!pending) return;
    this.digestAlertDay = today;
    await this.send("🟠 Cetronik: el resumen de la mañana no salió hoy. Revisa el bot de Telegram y los logs de la API.");
  }

  private async send(message: string) {
    try {
      await this.alert(message);
    } catch {
      // Si el aviso no sale, no hay nada más que hacer: el estado ya quedó en los logs de quien lo llamó.
    }
  }
}
