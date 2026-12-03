// Verifica las licencias de las dependencias de PRODUCCIÓN leyendo package-lock.json (sin red).
// Falla si aparece una licencia que no esté permitida o si un paquete no declara ninguna.
import { readFileSync } from "node:fs";

const ALLOWED = new Set([
  "MIT", "MIT-0", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "0BSD", "BlueOak-1.0.0",
  "CC0-1.0", "CC-BY-4.0", "Python-2.0", "Unlicense", "MPL-2.0", "Zlib",
]);

const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"));
const bad = [];
let checked = 0;

// Una expresión SPDX ("MIT OR Apache-2.0") se acepta si al menos una opción está permitida;
// "A AND B" exige que todas lo estén.
function ok(expr) {
  const clean = expr.replace(/[()]/g, " ").trim();
  if (/\bAND\b/.test(clean)) return clean.split(/\s+AND\s+/).every((p) => ok(p));
  return clean.split(/\s+OR\s+/).some((p) => ALLOWED.has(p.trim()));
}

for (const [path, pkg] of Object.entries(lock.packages)) {
  if (!path.startsWith("node_modules/")) continue; // los paquetes propios del monorepo no cuentan
  if (pkg.link) continue; // enlaces a los paquetes propios (workspaces)
  if (pkg.dev || pkg.devOptional || pkg.optional) continue; // solo lo que llega a producción
  checked++;
  const license = typeof pkg.license === "string" ? pkg.license : null;
  if (!license || !ok(license)) bad.push(`${path.replace(/^.*node_modules\//, "")}@${pkg.version}: ${license ?? "sin licencia declarada"}`);
}

if (checked === 0) {
  console.error("No se encontró ninguna dependencia de producción: el script no está revisando nada.");
  process.exit(1);
}
if (bad.length) {
  console.error(`Licencias no permitidas (${bad.length}):\n - ${bad.join("\n - ")}`);
  process.exit(1);
}
console.log(`OK: ${checked} dependencias de producción con licencias permitidas.`);
