"use client";
import { Download } from "lucide-react";
import Link from "next/link";
import { useApi } from "@/lib/useApi";
import { money, PAYMENT_LABEL } from "@/lib/format";
import type { StoreReport } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import { PeriodPicker, usePeriod } from "@/components/Period";
import { StoreNav } from "@/components/Store";

/**
 * Cierre del almacén: ventas de productos, costo de lo vendido y ganancia del periodo (por defecto, el mes).
 * Cifras aparte de Contabilidad (reparaciones): ni los pagos de equipos ni los gastos del taller entran aquí.
 */
export default function CierrePage() {
  const period = usePeriod("month");
  const { data: r, error, loading, reload } = useApi<StoreReport>(period.valid ? `/store/report?${period.query}` : null);
  const maxRevenue = Math.max(1, ...(r?.byProduct.map((p) => p.revenue) ?? [1]));

  return (
    <>
      <header className="topbar">
        <h1>Cierre del almacén</h1>
        <p className="sub">Ventas, costo y ganancia de los productos</p>
      </header>

      <div className="stack">
        <StoreNav />
        <PeriodPicker period={period} />
        {period.valid && (
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <span className="muted" style={{ fontSize: "0.85rem" }}>Para el contador:</span>
            {(["xlsx", "pdf"] as const).map((f) => (
              <a key={f} className="btn small ghost" href={`/api/store/report/export?format=${f}&${period.query}`} download>
                <Download size={14} aria-hidden /> {f === "xlsx" ? "Excel" : "PDF"}
              </a>
            ))}
          </div>
        )}
        {!period.valid && <ErrorBox message="La fecha inicial no puede ser posterior a la final." />}
        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !r && <Spinner />}

        {r && (
          <>
            <section className="kpi-main" aria-label="Ganancia">
              <div className="label">Ganancia del periodo</div>
              <div className={`value num ${r.sales.profit < 0 ? "neg" : ""}`}>{money(r.sales.profit)}</div>
              <div className="split">
                <div>
                  <b className="num">{money(r.sales.revenue)}</b>
                  <span>Ventas</span>
                </div>
                <div>
                  <b className="num">{money(r.sales.cost)}</b>
                  <span>Costo de lo vendido</span>
                </div>
              </div>
            </section>

            <div className="grid2">
              <div className="kpi">
                <div className="label">Ventas</div>
                <div className="value num">{r.sales.count}</div>
                <div className="hint">{r.sales.units} unidades · {r.voided.count} anuladas</div>
              </div>
              <div className="kpi">
                <div className="label">Margen</div>
                <div className="value num">{r.sales.margin === null ? "—" : `${String(r.sales.margin).replace(".", ",")} %`}</div>
                <div className="hint">Ganancia sobre ventas</div>
              </div>
              <div className="kpi">
                <div className="label">Inventario hoy</div>
                <div className="value num">{money(r.inventory.valueAtCost)}</div>
                <div className="hint">a costo · {r.inventory.units} unidades</div>
              </div>
              <Link href="/almacen/productos" className="kpi kpi-link">
                <div className="label">Por reponer</div>
                <div className="value num">{r.inventory.lowStock}</div>
                <div className="hint">en stock bajo o agotados ›</div>
              </Link>
            </div>

            <section className="card">
              <h2>Por producto</h2>
              {r.byProduct.length === 0 ? (
                <p className="muted">No hay ventas en este periodo.</p>
              ) : (
                <table className="report">
                  <thead>
                    <tr>
                      <th scope="col">Producto</th>
                      <th scope="col" className="n">Unid.</th>
                      <th scope="col" className="n">Ventas</th>
                      <th scope="col" className="n hide-xs">Costo</th>
                      <th scope="col" className="n">Ganancia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.byProduct.map((p) => (
                      <tr key={p.productId}>
                        <th scope="row">
                          <Link href={`/almacen/productos/${p.productId}`}>{p.name}</Link>
                          <span className="track" aria-hidden>
                            <span className="fill" style={{ width: `${(p.revenue / maxRevenue) * 100}%` }} />
                          </span>
                        </th>
                        <td className="n num">{p.units}</td>
                        <td className="n num">{money(p.revenue)}</td>
                        <td className="n num hide-xs">{money(p.cost)}</td>
                        <td className="n num">{money(p.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Total</th>
                      <td className="n num">{r.sales.units}</td>
                      <td className="n num">{money(r.sales.revenue)}</td>
                      <td className="n num hide-xs">{money(r.sales.cost)}</td>
                      <td className="n num">{money(r.sales.profit)}</td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </section>

            {r.byPaymentMethod.length > 0 && (
              <section className="card">
                <h2>Por medio de pago</h2>
                {r.byPaymentMethod.map((m) => (
                  <div key={m.method} className="expense">
                    <span>
                      {PAYMENT_LABEL[m.method]} <span className="muted">· {m.count} {m.count === 1 ? "venta" : "ventas"}</span>
                    </span>
                    <b className="num">{money(m.total)}</b>
                  </div>
                ))}
              </section>
            )}

            <p className="muted" style={{ fontSize: "0.82rem" }}>
              La ganancia usa el costo de cada producto en el momento de la venta. Las ventas anuladas no cuentan. Estas cifras no incluyen las reparaciones: esas están en Contabilidad.
            </p>
          </>
        )}
      </div>
    </>
  );
}
