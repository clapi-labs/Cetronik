import { summaryRows, type Report } from "./report.js";

/**
 * PDF sencillo generado a mano (A4, Helvetica, solo texto y líneas): sin dependencias que mantener.
 * Las fuentes estándar de PDF cubren el español (codificación WinAnsi).
 */

export const PAGE_W = 595;
const PAGE_H = 842;
export const MARGIN = 48;
export const LINE = 15;

/** Pesos en pesos colombianos: $1.234.567 */
export const pesos = (n: number) => {
  const digits = String(Math.abs(n));
  let out = "";
  for (let i = 0; i < digits.length; i++) out += (i && (digits.length - i) % 3 === 0 ? "." : "") + digits[i];
  return `${n < 0 ? "-" : ""}$${out}`;
};

/** Ancho aproximado en puntos (Helvetica): todos los dígitos y «$» miden 0,556 em; «.» y «,» 0,278; «-» 0,333. */
function width(text: string, size: number): number {
  let w = 0;
  for (const ch of text) w += /[\d$]/.test(ch) ? 556 : /[.,:; ]/.test(ch) ? 278 : ch === "-" ? 333 : /[A-Z]/.test(ch) ? 667 : /[ilIjt]/.test(ch) ? 250 : 520;
  return (w * size) / 1000;
}

/** Texto a la codificación del PDF: lo que no cabe en WinAnsi se sustituye, y se escapan los paréntesis y la barra. */
function pdfText(s: string): string {
  const clean = s
    .replace(/[—–]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F]/g, " ")
    .replace(/[^ -ÿ]/g, "?");
  return clean.replace(/[\\()]/g, (c) => `\\${c}`);
}

export class Doc {
  private pages: string[][] = [[]];
  private y = PAGE_H - MARGIN;

  private get page() {
    return this.pages[this.pages.length - 1]!;
  }

  /** Salta a otra página si no quedan `needed` puntos. */
  ensure(needed: number) {
    if (this.y - needed < MARGIN) {
      this.pages.push([]);
      this.y = PAGE_H - MARGIN;
    }
  }

  text(s: string, x: number, opts: { size?: number; bold?: boolean; right?: boolean } = {}) {
    const size = opts.size ?? 10;
    const at = opts.right ? x - width(s, size) : x;
    this.page.push(`BT /${opts.bold ? "F2" : "F1"} ${size} Tf ${at.toFixed(2)} ${this.y.toFixed(2)} Td (${pdfText(s)}) Tj ET`);
  }

  rule() {
    this.page.push(`0.6 w ${MARGIN} ${(this.y - 4).toFixed(2)} m ${PAGE_W - MARGIN} ${(this.y - 4).toFixed(2)} l S`);
  }

  next(lines = 1) {
    this.y -= LINE * lines;
  }

  build(): Buffer {
    const objs: string[] = [];
    objs.push("<< /Type /Catalog /Pages 2 0 R >>");
    const kids = this.pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ");
    objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${this.pages.length} >>`);
    objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    this.pages.forEach((p, i) => {
      const stream = p.join("\n");
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
      objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    });
    let out = "%PDF-1.4\n";
    const offsets: number[] = [];
    objs.forEach((o, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(out, "latin1");
  }
}

export const trunc = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…`.replace("…", ".") : s);

export function reportToPdf(r: Report): Buffer {
  const d = r.summary;
  const doc = new Doc();
  const right = PAGE_W - MARGIN;

  doc.text(`${r.business} - Contabilidad`, MARGIN, { size: 16, bold: true });
  doc.next();
  doc.text(`Periodo: ${r.range.from} a ${r.range.to}   |   Generado: ${r.generatedOn}`, MARGIN, { size: 9 });
  doc.next(2);

  doc.text("Resumen", MARGIN, { size: 12, bold: true });
  doc.rule();
  doc.next();
  summaryRows(r).forEach(([label, value], i) => {
    doc.text(label.trim(), MARGIN + (label.startsWith(" ") ? 14 : 0), { bold: label === "Utilidad" });
    doc.text(i < 5 ? pesos(value) : String(value), right, { right: true, bold: label === "Utilidad" });
    doc.next();
  });

  const section = (title: string, head: [string, string]) => {
    doc.next();
    doc.ensure(LINE * 4);
    doc.text(title, MARGIN, { size: 12, bold: true });
    doc.rule();
    doc.next();
    doc.text(head[0], MARGIN, { bold: true });
    doc.text(head[1], right, { right: true, bold: true });
    doc.next();
  };
  if (d.repaired.byType.length) {
    section("Equipos reparados por tipo", ["Tipo", "Cantidad"]);
    for (const t of d.repaired.byType) {
      doc.ensure(LINE);
      doc.text(trunc(t.type, 60), MARGIN);
      doc.text(String(t.count), right, { right: true });
      doc.next();
    }
  }
  if (d.expenses.byCategory.length) {
    section("Gastos por categoría", ["Categoría", "Total"]);
    for (const c of d.expenses.byCategory) {
      doc.ensure(LINE);
      doc.text(trunc(c.category, 60), MARGIN);
      doc.text(pesos(c.total), right, { right: true });
      doc.next();
    }
  }

  const detail = (title: string, cols: [string, string, string], rows: { a: string; b: string; c: string; amount: number }[], total: number, totalLabel: string) => {
    doc.next();
    doc.ensure(LINE * 4);
    doc.text(title, MARGIN, { size: 12, bold: true });
    doc.rule();
    doc.next();
    const head = () => {
      doc.text("Fecha", MARGIN, { bold: true });
      doc.text(cols[0], MARGIN + 70, { bold: true });
      doc.text(cols[1], MARGIN + 270, { bold: true });
      doc.text(cols[2], right, { right: true, bold: true });
      doc.next();
    };
    head();
    for (const row of rows) {
      doc.ensure(LINE);
      doc.text(row.a, MARGIN);
      doc.text(trunc(row.b, 38), MARGIN + 70);
      doc.text(trunc(row.c, 26), MARGIN + 270);
      doc.text(pesos(row.amount), right, { right: true });
      doc.next();
    }
    doc.ensure(LINE * 2);
    doc.rule();
    doc.next();
    doc.text(totalLabel, MARGIN, { bold: true });
    doc.text(pesos(total), right, { right: true, bold: true });
    doc.next();
  };
  if (r.payments.length) detail("Ingresos", ["Tipo", "Equipo", "Valor"], r.payments.map((p) => ({ a: p.day, b: p.kind, c: p.orderCode, amount: p.amount })), d.income.total, "Total ingresos");
  if (r.expenses.length) detail("Gastos", ["Concepto", "Categoría", "Valor"], r.expenses.map((e) => ({ a: e.day, b: e.concept, c: e.category, amount: e.amount })), d.expenses.total, "Total gastos");

  return doc.build();
}
