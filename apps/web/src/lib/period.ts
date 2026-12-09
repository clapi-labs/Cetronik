import { addDays } from "./format";

export type Preset = "today" | "week" | "month" | "lastMonth" | "custom";

export const PRESETS: readonly (readonly [Preset, string])[] = [
  ["today", "Hoy"],
  ["week", "7 días"],
  ["month", "Este mes"],
  ["lastMonth", "Mes pasado"],
  ["custom", "Elegir fechas"],
];

/** Rango AAAA-MM-DD (ambos incluidos) de un periodo con nombre, contado desde hoy en Colombia. */
export function presetRange(p: Exclude<Preset, "custom">, today: string) {
  const monthStart = `${today.slice(0, 8)}01`;
  switch (p) {
    case "today":
      return { from: today, to: today };
    case "week":
      return { from: addDays(today, -6), to: today };
    case "month":
      return { from: monthStart, to: today };
    case "lastMonth": {
      const to = addDays(monthStart, -1);
      return { from: `${to.slice(0, 8)}01`, to };
    }
  }
}
