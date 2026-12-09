"use client";
import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { useApi } from "@/lib/useApi";
import { addDays, money, todayBogota } from "@/lib/format";
import type { Dashboard } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import DailyChart from "@/components/DailyChart";

type Preset = "today" | "week" | "month" | "lastMonth" | "custom";

function presetRange(p: Exclude<Preset, "custom">, today: string) {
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

export default function ContabilidadPage() {
  const today = useMemo(() => todayBogota(), []);
  const [preset, setPreset] = useState<Preset>("month");
  const [custom, setCustom] = useState({ from: `${today.slice(0, 8)}01`, to: today });
  const range = preset === "custom" ? custom : presetRange(preset, today);
  const valid = range.from <= range.to;
  const { data: d, error, loading, reload } = useApi<Dashboard>(valid ? `/dashboard?from=${range.from}&to=${range.to}` : null);

  const maxType = Math.max(1, ...(d?.repaired.byType.map((t) => t.count) ?? [1]));
  const maxCat = Math.max(1, ...(d?.expenses.byCategory.map((c) => c.total) ?? [1]));

  return (
    <>
      <header className="topbar">
        <h1>Contabilidad</h1>
        <p className="sub">Cómo va el negocio</p>
      </header>

      <div className="stack">
        <div className="chips" role="group" aria-label="Periodo">
          {(
            [
              ["today", "Hoy"],
              ["week", "7 días"],
              ["month", "Este mes"],
              ["lastMonth", "Mes pasado"],
              ["custom", "Elegir fechas"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} className="chip" aria-pressed={preset === id} onClick={() => setPreset(id)}>
              {label}
            </button>
          ))}
        </div>

        {preset === "custom" && (
          <div className="dates">
            <label className="field">
              Desde
              <input className="input" type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            </label>
            <label className="field">
              Hasta
              <input className="input" type="date" value={custom.to} min={custom.from} max={today} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
            </label>
          </div>
        )}
        {valid && (
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <span className="muted" style={{ fontSize: "0.85rem" }}>Para el contador:</span>
            {(["xlsx", "pdf"] as const).map((f) => (
              <a key={f} className="btn small ghost" href={`/api/dashboard/export?format=${f}&from=${range.from}&to=${range.to}`} download>
                <Download size={14} aria-hidden /> {f === "xlsx" ? "Excel" : "PDF"}
              </a>
            ))}
          </div>
        )}
        {!valid && <ErrorBox message="La fecha inicial no puede ser posterior a la final." />}
        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !d && <Spinner />}

        {d && (
          <>
            <section className="kpi-main" aria-label="Utilidad">
              <div className="label">Utilidad del periodo</div>
              <div className={`value num ${d.profit < 0 ? "neg" : ""}`}>{money(d.profit)}</div>
              <div className="split">
                <div>
                  <b className="num">{money(d.income.total)}</b>
                  <span>Ingresos</span>
                </div>
                <div>
                  <b className="num">{money(d.expenses.total)}</b>
                  <span>Gastos</span>
                </div>
              </div>
            </section>

            <div className="grid2">
              <div className="kpi">
                <div className="label">Equipos reparados</div>
                <div className="value num">{d.repaired.count}</div>
                <div className="hint">Devueltos sin reparar: {d.returned.count}</div>
              </div>
              <div className="kpi">
                <div className="label">Entregados</div>
                <div className="value num">{d.delivered.count}</div>
                <div className="hint">Recibidos: {d.received.count}</div>
              </div>
              <div className="kpi">
                <div className="label">Tiempo promedio</div>
                <div className="value num">{d.averageRepairDays === null ? "—" : `${d.averageRepairDays} d`}</div>
                <div className="hint">De recibido a terminado</div>
              </div>
              <div className="kpi">
                <div className="label">Abonos por recibir</div>
                <div className="value num">{money(d.current.pendingDepositsAmount)}</div>
                <div className="hint">{d.current.pendingDepositsCount} equipo(s) hoy</div>
              </div>
            </div>

            <section className="card">
              <h2>Ingresos y gastos por día</h2>
              <DailyChart data={d.daily} />
              <p className="muted num" style={{ fontSize: "0.85rem", marginTop: 6 }}>
                Abonos {money(d.income.deposits)} · Saldos cobrados al entregar {money(d.income.balances)}
              </p>
            </section>

            <section className="card">
              <h2>Reparados por tipo</h2>
              {d.repaired.byType.length === 0 ? (
                <p className="muted">Aún no hay equipos reparados en este periodo.</p>
              ) : (
                d.repaired.byType.map((t) => (
                  <div key={t.type} className="bar-row">
                    <span className="name">{t.type}</span>
                    <span className="track"><span className="fill" style={{ width: `${(t.count / maxType) * 100}%`, display: "block" }} /></span>
                    <b className="num">{t.count}</b>
                  </div>
                ))
              )}
            </section>

            <section className="card">
              <h2>Gastos por categoría</h2>
              {d.expenses.byCategory.length === 0 ? (
                <p className="muted">No hay gastos en este periodo.</p>
              ) : (
                d.expenses.byCategory.map((c) => (
                  <div key={c.category} className="bar-row">
                    <span className="name">{c.category}</span>
                    <span className="track"><span className="fill alt" style={{ width: `${(c.total / maxCat) * 100}%`, display: "block" }} /></span>
                    <b className="num">{money(c.total)}</b>
                  </div>
                ))
              )}
            </section>
          </>
        )}
      </div>
    </>
  );
}
