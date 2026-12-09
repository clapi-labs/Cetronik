"use client";
import { useState } from "react";
import { useApi } from "@/lib/useApi";
import type { ReminderView, RemindersResponse } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import { ReminderRow } from "@/components/Reminders";

const VIEWS: { key: ReminderView; label: string; empty: string }[] = [
  { key: "due", label: "Pendientes", empty: "No tienes recordatorios pendientes. Aquí aparecen las cotizaciones sin respuesta y los equipos sin retirar." },
  { key: "upcoming", label: "Próximos", empty: "No hay recordatorios programados." },
  { key: "history", label: "Historial", empty: "Todavía no has atendido ni descartado recordatorios." },
];

export default function RecordatoriosPage() {
  const [view, setView] = useState<ReminderView>("due");
  const { data, error, loading, reload } = useApi<RemindersResponse>(`/reminders?view=${view}`);

  const current = VIEWS.find((v) => v.key === view)!;
  const items = data?.items ?? [];

  return (
    <>
      <header className="topbar">
        <h1>Recordatorios</h1>
        <p className="sub">Cotizaciones sin respuesta y equipos sin retirar</p>
      </header>

      <div className="stack">
        <div className="chips" role="group" aria-label="Ver recordatorios">
          {VIEWS.map((v) => (
            <button key={v.key} className="chip" aria-pressed={view === v.key} onClick={() => setView(v.key)}>
              {v.label}
              {data && v.key !== "history" && <span className="count">{data.counts[v.key]}</span>}
            </button>
          ))}
        </div>

        {view !== "history" && (
          <p className="muted" style={{ fontSize: "0.82rem" }}>
            Mientras WhatsApp no esté conectado, estos avisos los haces tú: contacta al cliente y márcalo como atendido.
          </p>
        )}

        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data && <Spinner />}
        {data && items.length === 0 && <p className="empty">{current.empty}</p>}

        {items.length > 0 && (
          <section className="card">
            {items.map((r) => (
              <ReminderRow key={r.id} r={r} onChanged={reload} />
            ))}
          </section>
        )}
      </div>
    </>
  );
}
