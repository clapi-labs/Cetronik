/**
 * Lista de precios con la que empieza el negocio: la de Cetronik (PDF de diciembre de 2026). Se carga la primera vez
 * que el negocio abre su lista; después solo la cambia el dueño desde el portal (Lista de precios).
 *
 * `depositPct`: abono que se pide antes de arreglarlo. El microondas pide la mitad; la revisión del televisor se paga
 * por adelantado (100 %).
 */
export type PriceSeed = { device: string; service: string; price: number; depositPct: number | null };

export const DEFAULT_PRICE_LIST: readonly PriceSeed[] = [
  { device: "Ventilador", service: "Arreglo pequeño de pedestal", price: 70000, depositPct: null },
  { device: "Ventilador", service: "Arreglo grande de pedestal", price: 80000, depositPct: null },
  { device: "Ventilador", service: "Arreglo pequeño de torre", price: 70000, depositPct: null },
  { device: "Ventilador", service: "Arreglo grande de torre", price: 100000, depositPct: null },
  { device: "Ventilador", service: "Cambio de motor completo", price: 100000, depositPct: null },
  { device: "Ventilador", service: "Cambio de cuello", price: 30000, depositPct: null },
  { device: "Ventilador", service: "Mantenimiento y limpieza", price: 50000, depositPct: null },
  { device: "Horno microondas", service: "Reparación", price: 100000, depositPct: 50 },
  { device: "Horno eléctrico gratinador", service: "Reparación", price: 90000, depositPct: null },
  { device: "Freidora de aire", service: "Reparación", price: 70000, depositPct: null },
  { device: "Licuadora", service: "Cambio de cuchilla y acople (Oster)", price: 50000, depositPct: null },
  { device: "Licuadora", service: "Cambio de control de velocidades", price: 30000, depositPct: null },
  { device: "Licuadora", service: "Cambio de motor (Oster o Imusa)", price: 80000, depositPct: null },
  { device: "Licuadora", service: "Cambio de acople (Imusa gris)", price: 20000, depositPct: null },
  { device: "Olla arrocera", service: "Reparación", price: 40000, depositPct: null },
  { device: "Cafetera", service: "Reparación y mantenimiento", price: 40000, depositPct: null },
  { device: "Cafetera", service: "Cambio de resistencia", price: 80000, depositPct: null },
  { device: "Secador o plancha de pelo", service: "Reparación", price: 40000, depositPct: null },
  { device: "Televisor", service: "Revisión", price: 30000, depositPct: 100 },
  { device: "Otros", service: "Mano de obra (corte y anexo de cables)", price: 20000, depositPct: null },
];
