"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { dateTime, formText, money, PAYMENT_LABEL, saleLabel, whoName } from "@/lib/format";
import type { Sale } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import { PeriodPicker, usePeriod } from "@/components/Period";
import { StoreNav } from "@/components/Store";

/** Historial de ventas de productos del periodo. Una venta equivocada se anula (el stock vuelve); no se borra. */
export default function VentasPage() {
  const period = usePeriod("today");
  const { data, error, loading, reload } = useApi<Sale[]>(period.valid ? `/store/sales?${period.query}` : null);
  const [voiding, setVoiding] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const live = (data ?? []).filter((s) => !s.voidedAt);
  const total = live.reduce((a, s) => a + s.total, 0);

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

        <div className="card row between">
          <div>
            <div className="muted" style={{ fontSize: "0.8rem" }}>Vendido en el periodo</div>
            <div className="num" style={{ fontSize: "1.6rem", fontWeight: 700 }}>{money(total)}</div>
          </div>
          <div className="muted num" style={{ textAlign: "right" }}>
            {live.length} {live.length === 1 ? "venta" : "ventas"}
          </div>
        </div>

        {msg && <div className={msg.ok ? "notice" : "error"} role={msg.ok ? "status" : "alert"}>{msg.text}</div>}
        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data && <Spinner />}
        {data && data.length === 0 && <p className="empty">No hay ventas en este periodo.</p>}

        {data && data.length > 0 && (
          <ul className="card sale-list" aria-label="Ventas">
            {data.map((s) => (
              <li key={s.id} className={`sale${s.voidedAt ? " voided" : ""}`}>
                <div className="row between">
                  <div className="what">
                    <b>
                      {saleLabel(s.number)} · {PAYMENT_LABEL[s.paymentMethod]}
                    </b>
                    <span className="muted" style={{ fontSize: "0.85rem" }}>
                      {dateTime(s.soldAt)}
                      {whoName(s.soldBy) && ` · vendió ${whoName(s.soldBy)}`}
                    </span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <b className="num amount">{money(s.total)}</b>
                    {s.voidedAt ? <div className="stock out">Anulada</div> : <div className="muted num" style={{ fontSize: "0.8rem" }}>ganancia {money(s.total - s.totalCost)}</div>}
                  </div>
                </div>
                <ul className="sale-items">
                  {s.items.map((i) => (
                    <li key={i.id}>
                      <span>
                        {i.quantity} × {i.name}
                      </span>
                      <span className="num">{money(i.quantity * i.unitPrice)}</span>
                    </li>
                  ))}
                </ul>
                {s.note && <p className="muted" style={{ fontSize: "0.85rem" }}>Nota: {s.note}</p>}
                {s.voidedAt && <p className="muted" style={{ fontSize: "0.85rem" }}>Anulada el {dateTime(s.voidedAt)}{whoName(s.voidedBy) && ` por ${whoName(s.voidedBy)}`}: {s.voidReason}</p>}
                {!s.voidedAt &&
                  (voiding === s.id ? (
                    <form className="stack void-form" onSubmit={(e) => voidSale(e, s)} aria-label={`Anular ${saleLabel(s.number)}`}>
                      <label className="field">
                        ¿Por qué se anula?
                        <input className="input" name="reason" required maxLength={200} placeholder="Ej. devolución, se cobró dos veces" autoFocus />
                      </label>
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
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
