"use client";
import { useApi } from "@/lib/useApi";
import { dateTime, sizeLabel } from "@/lib/format";
import type { SystemHealth } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";

const uptime = (s: number) => (s >= 86_400 ? `${Math.floor(s / 86_400)} d ${Math.floor((s % 86_400) / 3600)} h` : s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 60)} min`);

function Line({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
      <span>{label}</span>
      <b style={bad ? { color: "var(--danger)" } : undefined}>{value}</b>
    </div>
  );
}

export default function SaludPage() {
  const { data, error, loading, reload } = useApi<SystemHealth>("/system/health");
  const when = (v: string | null) => (v ? dateTime(v) : "nunca");
  return (
    <>
      <div className="topbar">
        <div>
          <h1>Salud del sistema</h1>
          <p className="sub">Cómo está funcionando Cetronik ahora</p>
        </div>
      </div>
      {error && <ErrorBox message={error} />}
      {loading && !data && <Spinner />}
      {data && (
        <>
          <section className="card">
            <h2>Servidor</h2>
            <Line label="Base de datos" value={data.database.up ? "Responde" : "No responde"} bad={!data.database.up} />
            <Line label="Tamaño de la base" value={sizeLabel(data.database.sizeBytes)} />
            <Line label="Encendido hace" value={uptime(data.server.uptimeSeconds)} />
            <Line label="Memoria de la API" value={sizeLabel(data.server.memoryBytes)} />
          </section>
          <section className="card">
            <h2>WhatsApp</h2>
            <Line label="Conexión" value={data.whatsapp.configured ? "Configurada" : "Sin configurar"} bad={!data.whatsapp.configured} />
            <Line label="Último mensaje recibido" value={when(data.whatsapp.lastReceivedAt)} />
            <Line label="Último mensaje enviado" value={when(data.whatsapp.lastSentAt)} />
            <Line label="Atascados en cola" value={String(data.whatsapp.stuck)} bad={data.whatsapp.stuck > 0} />
            <Line label="Fallidos en las últimas 24 horas" value={String(data.whatsapp.failed24h)} bad={data.whatsapp.failed24h > 0} />
          </section>
          <button type="button" className="btn ghost" onClick={() => void reload()}>
            Actualizar ({dateTime(data.checkedAt)})
          </button>
        </>
      )}
    </>
  );
}
