"use client";
import { ChevronDown } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useIsOwner } from "@/lib/me";
import { dateTime, formText, money, PAYMENT_LABEL, saleLabel, whoName } from "@/lib/format";
import type { Sale } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import { PeriodPicker, usePeriod } from "@/components/Period";
import { StoreNav } from "@/components/Store";

/**
 * Historial de ventas del periodo: una línea por venta; al tocarla se ven los productos y se puede anular.
 * Una venta equivocada se anula (las unidades vuelven al inventario); no se borra.
 */
export default function VentasPage() {
  const period = usePeriod("today");
  const owner = useIsOwner(); // la ganancia es del dueño (#30)
  const { data, error, loading, reload } = useApi<Sale[]>(period.valid ? `/store/sales?${period.query}` : null);
  const [open, setOpen] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const live = (data ?? []).filter((s) => !s.voidedAt);
  const total = live.reduce((a, s) => a + s.total, 0);
  const units = live.reduce((a, s) => a + s.items.reduce((b, i) => b + i.quantity, 0), 0);

  async function voidSale(e: FormEvent<HTMLFormElement>, sale: Sale) {
    e.preventDefault();
    const reason = formText(new FormData(e.currentTarget), "reason");
    setBusy(true);
    setMsg(null);
    try {
      await api(`/store/sales/${sale.id}/void`, { method: "POST", body: JSON.stringify({ reason }) });
      setVoiding(null);
      setMsg({ ok: true, text: `Venta ${saleLabel(sale.number)} anulada: las unidades volvieron al inventario.` });
      await reload();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "No se pudo anular la venta" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <h1>Ventas</h1>
        <p className="sub">Ventas de productos del almacén</p>
      </header>

      <div className="stack">
        <StoreNav />
        <PeriodPicker period={period} />
        {!period.valid && <ErrorBox message="La fecha inicial no puede ser posterior a la final." />}

        {data && (
          <div className="kpis wide">
            <div>
              <b className="num">{money(total)}</b>
              <span>vendido en el periodo</span>
            </div>
            <div>
              <b className="num">{live.length}</b>
              <span>
                {live.length === 1 ? "venta" : "ventas"} · {units} {units === 1 ? "unidad" : "unidades"}
              </span>
            </div>
          </div>
        )}

        {msg && <div className={msg.ok ? "notice" : "error"} role={msg.ok ? "status" : "alert"}>{msg.text}</div>}
        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data && <Spinner />}
        {data && data.length === 0 && <p className="empty">No hay ventas en este periodo.</p>}
        {data && data.length >= 1000 && <p className="notice" role="status">Se muestran las 1.000 ventas más recientes y el total es de esas. Elige un periodo más corto o mira el Cierre.</p>}

        {data && data.length > 0 && (
          <ul className="sale-list" aria-label="Ventas">
            {data.map((s) => {
              const isOpen = open === s.id;
              const n = s.items.reduce((b, i) => b + i.quantity, 0);
              return (
                <li key={s.id} className={`card sale${s.voidedAt ? " voided" : ""}`}>
                  <button type="button" className="sale-head" aria-expanded={isOpen} aria-controls={`sale-${s.id}`} onClick={() => setOpen(isOpen ? null : s.id)}>
                    <span className="sale-mid">
                      <span className="sale-what">{s.items.map((i) => i.name).join(", ")}</span>
                      <span className="muted">
                        <span className="mini">{saleLabel(s.number)}</span> {dateTime(s.soldAt)} · {PAYMENT_LABEL[s.paymentMethod]} · {n} {n === 1 ? "unidad" : "unidades"}
                      </span>
                    </span>
                    <span className="sale-right">
                      <b className="num amount">{money(s.total)}</b>
                      {s.voidedAt && <span className="stock out">Anulada</span>}
                    </span>
                    <ChevronDown size={16} aria-hidden className="sale-chev" />
                  </button>
                  {isOpen && (
                    <div className="sale-body" id={`sale-${s.id}`}>
                      <ul className="sale-items">
                        {s.items.map((i) => (
                          <li key={i.id}>
                            <span>
                              {i.quantity} × {i.name}
                              {i.quantity > 1 && <span className="muted"> ({money(i.unitPrice)} c/u)</span>}
                            </span>
                            <span className="num">{money(i.quantity * i.unitPrice)}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="muted sale-meta">
                        {whoName(s.soldBy) ? `Vendió ${whoName(s.soldBy)}` : "Venta del mostrador"}
                        {owner && !s.voidedAt && ` · ganancia ${money(s.total - s.totalCost)}`}
                      </p>
                      {s.note && <p className="muted sale-meta">Nota: {s.note}</p>}
                      {s.voidedAt && (
                        <p className="muted sale-meta">
                          Anulada el {dateTime(s.voidedAt)}
                          {whoName(s.voidedBy) && ` por ${whoName(s.voidedBy)}`}: {s.voidReason}. Las unidades volvieron al inventario.
                        </p>
                      )}
                      {!s.voidedAt &&
                        (voiding === s.id ? (
                          <form className="stack void-form" onSubmit={(e) => voidSale(e, s)} aria-label={`Anular ${saleLabel(s.number)}`}>
                            <label className="field">
                              ¿Por qué se anula?
                              <input className="input" name="reason" required maxLength={200} placeholder="Ej. devolución, se cobró dos veces" autoFocus />
                            </label>
                            <p className="muted sale-meta">Las unidades vuelven al inventario. La venta no se borra: queda tachada.</p>
                            <div className="row">
                              <button className="btn small danger" disabled={busy}>{busy ? "Anulando…" : "Anular venta"}</button>
                              <button type="button" className="btn small ghost" onClick={() => setVoiding(null)}>No</button>
                            </div>
                          </form>
                        ) : (
                          <button type="button" className="btn small ghost" onClick={() => (setMsg(null), setVoiding(s.id))}>
                            Anular
                          </button>
                        ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
