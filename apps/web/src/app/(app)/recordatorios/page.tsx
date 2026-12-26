"use client";
import { useState } from "react";
import { useApi } from "@/lib/useApi";
import type { ReminderView, RemindersResponse } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import { dayGroup, ReminderCard } from "@/components/Reminders";
import { useManualWhatsApp } from "@/lib/me";

const GROUPS = ["Hoy", "Mañana", "Esta semana", "Más adelante"] as const;

export default function RecordatoriosPage() {
  const manual = useManualWhatsApp();
  const [view, setView] = useState<ReminderView>("next");
  const { data, error, loading, reload } = useApi<RemindersResponse>(`/reminders?view=${view}`);
  const items = data?.items ?? [];
  const needs = items.filter((i) => i.state === "NEEDS");
  const scheduled = items.filter((i) => i.state === "SCHEDULED");
  const groups = GROUPS.map((g) => ({ g, items: scheduled.filter((i) => dayGroup(i.dueAt) === g) })).filter((x) => x.items.length);

  return (
    <>
      <header className="topbar">
        <h1>Recordatorios</h1>
        <p className="sub">{manual ? "Cuando toca, el mensaje queda en «Por enviar» para que lo mandes" : "Se envían solos por WhatsApp, de lunes a viernes de 9:30 a 6:00"}</p>
      </header>

      <div className="stack">
        {data && (
          <div className="rmd-sum">
            <div><b>{data.counts.today}</b><span>{manual ? "para hoy" : "salen hoy"}</span></div>
            <div className={data.counts.needs ? "warn" : ""}><b>{data.counts.needs}</b><span>necesitan a alguien</span></div>
            <div><b>{data.counts.sentWeek}</b><span>{manual ? "preparados en 7 días" : "enviados en 7 días"}</span></div>
          </div>
        )}

        <div className="chips" role="group" aria-label="Ver recordatorios">
          <button className="chip" aria-pressed={view === "next"} onClick={() => setView("next")}>{manual ? "Programados" : "Por enviar"}</button>
          <button className="chip" aria-pressed={view === "sent"} onClick={() => setView("sent")}>Enviados</button>
        </div>

        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data && <Spinner />}

        {data && view === "next" && (
          <>
            {items.length === 0 && <p className="empty">No hay recordatorios por enviar. Se programan solos al enviar una cotización o al terminar un equipo.</p>}
            {needs.length > 0 && (
              <section className="stack" aria-labelledby="g-needs">
                <h2 className="rmd-h" id="g-needs">Necesitan a alguien</h2>
                {needs.map((r) => <ReminderCard key={r.id} r={r} onChanged={reload} />)}
              </section>
            )}
            {groups.map(({ g, items: list }) => (
              <section key={g} className="stack" aria-labelledby={`g-${g}`}>
                <h2 className="rmd-h" id={`g-${g}`}>{g}</h2>
                {list.map((r) => <ReminderCard key={r.id} r={r} onChanged={reload} />)}
              </section>
            ))}
          </>
        )}

        {data && view === "sent" && (
          <>
            {items.length === 0 && <p className="empty">Todavía no se ha enviado ningún recordatorio.</p>}
            {items.map((r) => <ReminderCard key={r.id} r={r} onChanged={reload} />)}
          </>
        )}
      </div>
    </>
  );
}
