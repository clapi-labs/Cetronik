/**
 * SOLO DESARROLLO: recibe los mensajes del bot con getUpdates y los reenvía al webhook local,
 * para probar el bot sin dominio HTTPS. Pasan por los mismos controles que en producción
 * (secret token, chat autorizado, deduplicación), porque se envían a la ruta real.
 *   npm run telegram:poll -w @cetronik/api      (con la API corriendo)
 * Quita el webhook registrado en Telegram: en producción se vuelve a registrar con telegram:webhook.
 */
import { isBotToken } from "./telegram.js";

const token = process.env.TELEGRAM_BOT_TOKEN ?? "";
const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
const target = `http://127.0.0.1:${process.env.PORT ?? "4010"}/webhooks/telegram`;

if (process.env.NODE_ENV === "production") {
  console.error("telegram:poll es solo para desarrollo.");
  process.exit(1);
}
if (!isBotToken(token) || !secret) {
  console.error("Faltan TELEGRAM_BOT_TOKEN o TELEGRAM_WEBHOOK_SECRET en .env");
  process.exit(1);
}

const api = (method: string, body: Record<string, unknown>, ms = 40_000) =>
  fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  }).then((r) => r.json() as Promise<{ ok: boolean; result: unknown }>);

await api("deleteWebhook", { drop_pending_updates: false });
process.stdout.write("Escuchando mensajes del bot (Ctrl+C para salir)\n");

let offset = 0;
for (;;) {
  try {
    const res = await api("getUpdates", { offset, timeout: 25, allowed_updates: ["message", "callback_query"] });
    for (const update of (res.result as { update_id: number }[] | undefined) ?? []) {
      const r = await fetch(target, {
        method: "POST",
        headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
        body: JSON.stringify(update),
      });
      process.stdout.write(`update ${update.update_id} → ${r.status}\n`);
      // Solo se avanza si la API local respondió (un 5xx se reintenta en la próxima vuelta).
      if (r.status < 500) offset = update.update_id + 1;
    }
  } catch (e) {
    process.stderr.write(`poll: ${(e as Error).message}\n`);
    await new Promise((ok) => setTimeout(ok, 3000));
  }
}
