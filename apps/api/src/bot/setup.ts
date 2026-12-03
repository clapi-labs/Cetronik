/**
 * Registra el webhook del bot en Telegram (una vez, al desplegar o al cambiar de dominio).
 *   TELEGRAM_BOT_TOKEN y TELEGRAM_WEBHOOK_SECRET en el entorno (.env):
 *   npm run telegram:webhook -w @cetronik/api -- https://tu-dominio/webhooks/telegram
 * No imprime el token ni el secreto.
 */
import { isBotToken, setWebhook } from "./telegram.js";

const token = process.env.TELEGRAM_BOT_TOKEN ?? "";
const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
const url = process.argv[2] ?? "";

if (!isBotToken(token)) {
  console.error("TELEGRAM_BOT_TOKEN no tiene la forma de un token de BotFather.");
  process.exit(1);
}
if (!/^[A-Za-z0-9_-]{32,256}$/.test(secret)) {
  console.error("TELEGRAM_WEBHOOK_SECRET debe tener 32+ caracteres (letras, números, _ y -).");
  process.exit(1);
}
if (!url.startsWith("https://")) {
  console.error("Indica la URL HTTPS del webhook: npm run telegram:webhook -- https://tu-dominio/webhooks/telegram");
  process.exit(1);
}
await setWebhook(token, url, secret);
process.stdout.write(`Webhook de Telegram registrado en ${new URL(url).origin}${new URL(url).pathname}
`);
