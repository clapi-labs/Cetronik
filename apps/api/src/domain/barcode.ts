/**
 * Códigos de barras del almacén, sin librerías: validar lo que se escanea, generar códigos internos y dibujar la etiqueta.
 *
 * - Los productos que ya traen código (EAN-13, UPC-A, EAN-8 o cualquier Code 128) se registran con ese código: el lector
 *   del mostrador lo lee de la caja tal cual.
 * - Los que no traen se numeran con un EAN-13 de uso interno: prefijo 20–29 (reservado por GS1 para uso dentro de la
 *   tienda, nunca choca con un producto comercial) y dígito de control válido, así cualquier lector lo acepta.
 */

/** Lo que se admite como código: lo que un lector teclea (dígitos, letras y algunos signos), sin espacios. */
export const PRODUCT_CODE_RE = /^[A-Z0-9][A-Z0-9._/-]{2,31}$/;

/** Código tal como se guarda: sin espacios alrededor ni dentro, en mayúsculas. `null` si no es un código válido. */
export function normalizeProductCode(input: string): string | null {
  const code = input.trim().replace(/\s+/g, "").toUpperCase();
  return PRODUCT_CODE_RE.test(code) ? code : null;
}

/** Dígito de control GS1 (EAN-8, UPC-A, EAN-13) de los dígitos sin el control. */
export function gs1CheckDigit(body: string): number {
  let sum = 0;
  // Desde la derecha, los dígitos en posición impar pesan 3 y los pares 1.
  for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

/** ¿Es un código GS1 numérico (EAN-8, UPC-A o EAN-13) con su dígito de control correcto? */
export function isValidGs1(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return false;
  return gs1CheckDigit(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/** EAN-13 interno: «2» + 11 dígitos al azar + control. `random` se inyecta en las pruebas. */
export function internalEan13(random: () => number = Math.random): string {
  let body = "2";
  for (let i = 0; i < 11; i++) body += Math.floor(random() * 10).toString();
  return body + gs1CheckDigit(body);
}

// ---------- Dibujo ----------

/** Módulos de un código: «1» barra, «0» espacio, todos del mismo ancho. */
type Modules = string;

const EAN_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const EAN_G = EAN_L.map((p) => [...p].map((b) => (b === "1" ? "0" : "1")).reverse().join(""));
const EAN_R = EAN_L.map((p) => [...p].map((b) => (b === "1" ? "0" : "1")).join(""));
/** Paridad de los seis dígitos de la izquierda según el primer dígito (que no se dibuja: va implícito en esta mezcla). */
const EAN_PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

function ean13Modules(code: string): Modules {
  const first = Number(code[0]);
  let out = "101";
  for (let i = 1; i <= 6; i++) out += (EAN_PARITY[first]![i - 1] === "L" ? EAN_L : EAN_G)[Number(code[i])]!;
  out += "01010";
  for (let i = 7; i <= 12; i++) out += EAN_R[Number(code[i])]!;
  return out + "101";
}

function ean8Modules(code: string): Modules {
  let out = "101";
  for (let i = 0; i < 4; i++) out += EAN_L[Number(code[i])]!;
  out += "01010";
  for (let i = 4; i < 8; i++) out += EAN_R[Number(code[i])]!;
  return out + "101";
}

/** Anchos (barra, espacio, barra, …) de cada símbolo de Code 128, del 0 al 106 (Stop). */
const C128 = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];
export const CODE128_TABLE: readonly string[] = C128;
const START_B = 104;
const START_C = 105;
const STOP = 106;

/** Símbolos de Code 128: juego C (pares de dígitos, más compacto) si todo son dígitos en cantidad par; si no, juego B. */
export function code128Symbols(text: string): number[] {
  const symbols: number[] = [];
  if (/^(\d\d)+$/.test(text)) {
    symbols.push(START_C);
    for (let i = 0; i < text.length; i += 2) symbols.push(Number(text.slice(i, i + 2)));
  } else {
    symbols.push(START_B);
    for (const ch of text) symbols.push(ch.charCodeAt(0) - 32);
  }
  // Control: el símbolo de inicio más cada símbolo por su posición, módulo 103.
  const check = symbols.reduce((sum, s, i) => sum + s * (i === 0 ? 1 : i), 0) % 103;
  return [...symbols, check, STOP];
}

function code128Modules(text: string): Modules {
  let out = "";
  for (const s of code128Symbols(text)) {
    [...C128[s]!].forEach((w, i) => (out += (i % 2 === 0 ? "1" : "0").repeat(Number(w))));
  }
  return out;
}

export type Symbology = "EAN13" | "EAN8" | "CODE128";

/** Simbología con la que se imprime un código: la del producto comercial si la tiene, Code 128 si no. */
export function symbologyOf(code: string): Symbology {
  if (/^\d{13}$/.test(code) && isValidGs1(code)) return "EAN13";
  if (/^\d{12}$/.test(code) && isValidGs1(code)) return "EAN13"; // UPC-A = EAN-13 con un 0 delante; mismas barras
  if (/^\d{8}$/.test(code) && isValidGs1(code)) return "EAN8";
  return "CODE128";
}

/** Barras del código («1»/«0» por módulo), sin márgenes. */
export function barcodeModules(code: string): { symbology: Symbology; modules: Modules } {
  const symbology = symbologyOf(code);
  if (symbology === "EAN13") return { symbology, modules: ean13Modules(code.length === 12 ? `0${code}` : code) };
  if (symbology === "EAN8") return { symbology, modules: ean8Modules(code) };
  // Code 128 juego B solo cubre ASCII imprimible; normalizeProductCode ya garantiza eso.
  return { symbology, modules: code128Modules(code) };
}

const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Etiqueta en SVG: barras negras sobre blanco, márgenes en blanco a los lados (los lectores los necesitan)
 * y el código legible debajo. Escala en módulos de 2 unidades; el SVG se ajusta al ancho de la etiqueta.
 */
export function barcodeSvg(code: string, opts: { label?: string } = {}): string {
  const { modules } = barcodeModules(code);
  const unit = 2;
  const quiet = 12 * unit;
  const barH = 70;
  const textH = opts.label ? 34 : 18;
  const width = modules.length * unit + quiet * 2;
  const height = barH + textH + 8;
  let rects = "";
  for (let i = 0; i < modules.length; ) {
    if (modules[i] !== "1") {
      i++;
      continue;
    }
    let j = i;
    while (modules[j] === "1") j++;
    rects += `<rect x="${quiet + i * unit}" y="4" width="${(j - i) * unit}" height="${barH}"/>`;
    i = j;
  }
  const text = `<text x="${width / 2}" y="${barH + 20}" font-family="monospace" font-size="15" text-anchor="middle">${xmlEscape(code)}</text>`;
  const label = opts.label ? `<text x="${width / 2}" y="${barH + 37}" font-family="sans-serif" font-size="13" text-anchor="middle">${xmlEscape(opts.label)}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Código de barras ${xmlEscape(code)}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects}</g>${text}${label}</svg>`;
}
