import { crc32 } from "node:zlib";
import { summaryRows, type Report } from "./report.js";

/**
 * Libro de Excel (.xlsx) generado a mano: un .xlsx es un zip de XML y no hace falta una librería (menos código de
 * terceros que mantener y auditar). Las celdas de texto van como «inline strings» y los importes como números reales,
 * para que el contador pueda sumarlos.
 */

type Cell = string | number | null;

const esc = (s: string) =>
  // Quita los caracteres de control que XML no admite y escapa los especiales.
  // eslint-disable-next-line no-control-regex
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const col = (i: number) => String.fromCharCode(65 + i);

// Estilos: 0 normal, 1 negrita, 2 importe en pesos, 3 negrita + importe.
function sheetXml(rows: Cell[][], opts: { bold?: Set<number>; money?: (row: number, col: number) => boolean; widths: number[] }): string {
  const body = rows
    .map((cells, r) => {
      const cs = cells
        .map((v, c) => {
          if (v === null || v === "") return "";
          const ref = `${col(c)}${r + 1}`;
          const bold = opts.bold?.has(r);
          if (typeof v === "number") return `<c r="${ref}" s="${(opts.money?.(r, c) ? 2 : 0) + (bold ? 1 : 0)}"><v>${v}</v></c>`;
          return `<c r="${ref}" t="inlineStr" s="${bold ? 1 : 0}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
        })
        .join("");
      return `<row r="${r + 1}">${cs}</row>`;
    })
    .join("");
  const cols = opts.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** Zip sin compresión (método «store»): suficiente para un archivo pequeño y sin dependencias. */
function zip(files: { name: string; data: string }[]): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name);
    const data = Buffer.from(f.data, "utf8");
    const crc = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4); // versión necesaria
    head.writeUInt16LE(0x0800, 6); // nombres en UTF-8
    head.writeUInt32LE(0, 8); // método store + hora
    head.writeUInt16LE(0x0021, 12); // fecha fija (1980-01-01): el archivo es reproducible
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(name.length, 26);
    local.push(head, name, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(0x0021, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(data.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += head.length + name.length + data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralBuf, end]);
}

export function reportToXlsx(r: Report): Buffer {
  const d = r.summary;
  const rows = summaryRows(r);
  const resumen: Cell[][] = [];
  const bold = new Set<number>();
  const moneyRows = new Set<number>(); // filas cuyo valor (columna B) es dinero
  const add = (cells: Cell[], opts: { bold?: boolean; money?: boolean } = {}) => {
    if (opts.bold) bold.add(resumen.length);
    if (opts.money) moneyRows.add(resumen.length);
    resumen.push(cells);
  };
  add([`${r.business} — Contabilidad`], { bold: true });
  add([`Periodo: ${r.range.from} a ${r.range.to}`]);
  add([`Generado: ${r.generatedOn}`]);
  add([]);
  add(["Concepto", "Valor"], { bold: true });
  // Las primeras cinco filas del resumen son dinero (ingresos, abonos, saldos, gastos, utilidad); el resto, conteos de equipos.
  rows.forEach(([k, v], i) => add([k, v], { money: i < 5, bold: k === "Utilidad" }));
  add([]);
  add(["Equipos reparados por tipo", "Cantidad"], { bold: true });
  for (const t of d.repaired.byType) add([t.type, t.count]);
  add([]);
  add(["Gastos por categoría", "Total"], { bold: true });
  for (const c of d.expenses.byCategory) add([c.category, c.total], { money: true });
  const resumenSheet = sheetXml(resumen, { bold, money: (row, c) => c === 1 && moneyRows.has(row), widths: [38, 16] });

  const pagos: Cell[][] = [["Fecha", "Tipo", "Equipo", "Valor"], ...r.payments.map((p): Cell[] => [p.day, p.kind, p.orderCode, p.amount]), [], ["Total ingresos", "", "", d.income.total]];
  const gastos: Cell[][] = [["Fecha", "Concepto", "Categoría", "Valor"], ...r.expenses.map((e): Cell[] => [e.day, e.concept, e.category, e.amount]), [], ["Total gastos", "", "", d.expenses.total]];

  return zip([
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Resumen" sheetId="1" r:id="rId1"/><sheet name="Ingresos" sheetId="2" r:id="rId2"/><sheet name="Gastos" sheetId="3" r:id="rId3"/></sheets></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: "xl/styles.xml", data: STYLES },
    { name: "xl/worksheets/sheet1.xml", data: resumenSheet },
    { name: "xl/worksheets/sheet2.xml", data: sheetXml(pagos, { bold: new Set([0, pagos.length - 1]), money: (row, c) => c === 3 && row > 0, widths: [12, 10, 10, 16] }) },
    { name: "xl/worksheets/sheet3.xml", data: sheetXml(gastos, { bold: new Set([0, gastos.length - 1]), money: (row, c) => c === 3 && row > 0, widths: [12, 34, 18, 16] }) },
  ]);
}
