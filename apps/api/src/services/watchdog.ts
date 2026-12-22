import type { PrismaClient } from "@prisma/client";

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

/**
 * Vigilante: deja en los logs, con nivel de error, cuando la base cae o se recupera. Solo avisa al cambiar de estado,
 * para no llenar los logs. Los avisos nunca llevan datos de clientes: solo qué servicio falló.
 */
export class Watchdog {
  private dbDown = false;
  private failures = 0;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly alert: (message: string) => Promise<void>,
    private readonly opts: { failuresBeforeAlert?: number } = {},
  ) {}

  /** Se llama cada minuto. Devuelve si la base respondió. */
  async check(): Promise<boolean> {
    const up = await dbIsUp(this.prisma);
    if (!up) {
      this.failures += 1;
      if (!this.dbDown && this.failures >= (this.opts.failuresBeforeAlert ?? 2)) {
        this.dbDown = true;
        await this.send("🔴 Cetronik: la base de datos no responde. El portal no puede trabajar.");
      }
      return false;
    }
    this.failures = 0;
    if (this.dbDown) {
      this.dbDown = false;
      await this.send("🟢 Cetronik: la base de datos volvió a responder.");
    }
    return true;
  }

  private async send(message: string) {
    try {
      await this.alert(message);
    } catch {
      // Si el aviso no sale, no hay nada más que hacer: el estado ya quedó en los logs de quien lo llamó.
    }
  }
}
