"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { formText, money, parsePesos, sizeLabel } from "@/lib/format";
import type { SystemUsage } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";

const rate = (v: string) => (/\d/.test(v) ? parsePesos(v) : null);
const cost = (v: number | null) => (v === null ? "sin tarifa" : money(v));

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

export default function CostosPage() {
  const { data, error, loading, reload } = useApi<SystemUsage>("/system/usage");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setFormError(null);
    try {
      await api("/system/costs", { method: "PUT", body: JSON.stringify({ templateCost: rate(formText(f, "templateCost")), serverMonthlyCost: rate(formText(f, "serverMonthlyCost")) }) });
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudieron guardar las tarifas");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Costos</h1>
          <p className="sub">Lo que ha consumido Cetronik este mes</p>
        </div>
      </div>
      {error && <ErrorBox message={error} />}
      {loading && !data && <Spinner />}
      {data && (
        <>
          <section className="card">
            <h2>Estimado del mes</h2>
            <Line label="Plantillas de WhatsApp" value={cost(data.costs.whatsapp)} />
            <Line label="Servidor" value={cost(data.costs.server)} />
            <Line label="Total" value={money(data.costs.total)} />
          </section>
          <section className="card">
            <h2>Consumo</h2>
            <Line label="Mensajes enviados" value={String(data.messages.sent)} />
            <Line label="Con plantilla (se cobran)" value={String(data.messages.templates)} />
            <Line label="Texto libre (dentro de 24 horas)" value={String(data.messages.free)} />
            <Line label="Mensajes recibidos" value={String(data.messages.received)} />
            <Line label="Espacio en fotos y archivos" value={sizeLabel(data.storageBytes)} />
            {data.messages.byTemplate.map((t) => (
              <Line key={t.name} label={t.name} value={String(t.count)} />
            ))}
          </section>
          <form className="card" onSubmit={(e) => void save(e)}>
            <h2>Tarifas (en pesos)</h2>
            <label>
              Cuánto cuesta cada plantilla
              <input className="input" name="templateCost" inputMode="numeric" defaultValue={data.rates.templateCost ?? ""} />
            </label>
            <label>
              Cuánto cuesta el servidor al mes
              <input className="input" name="serverMonthlyCost" inputMode="numeric" defaultValue={data.rates.serverMonthlyCost ?? ""} />
            </label>
            {formError && <ErrorBox message={formError} />}
            <button className="btn" disabled={busy}>{busy ? "Guardando…" : "Guardar tarifas"}</button>
          </form>
        </>
      )}
    </>
  );
}
