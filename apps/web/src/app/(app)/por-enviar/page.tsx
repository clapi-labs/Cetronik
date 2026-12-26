"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { dateTime, phoneLabel, waLink } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import type { OutboxItem, OutboxResponse } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import { OutboxCard } from "@/components/SendWhatsApp";

export default function PorEnviarPage() {
  const { data, error, loading, reload } = useApi<OutboxResponse>("/outbox");
  const [failed, setFailed] = useState<string | null>(null);

  // Al volver de WhatsApp (o si otro aparato envió algo) la lista se pone al día.
  useEffect(() => {
    const refresh = () => !document.hidden && void reload();
    document.addEventListener("visibilitychange", refresh);
    const timer = setInterval(refresh, 15_000);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
    };
  }, [reload]);

  async function restore(m: OutboxItem) {
    setFailed(null);
    try {
      await api(`/outbox/${m.id}/restore`, { method: "POST", body: "{}" });
      await reload();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "No se pudo devolver a la lista");
    }
  }

  return (
    <>
      <header className="topbar">
        <h1>Por enviar</h1>
        <p className="sub">Toca el botón verde: se abre el chat del cliente en tu WhatsApp con el mensaje escrito</p>
      </header>

      <div className="stack">
        {error && <ErrorBox message={error} onRetry={reload} />}
        {failed && <ErrorBox message={failed} />}
        {loading && !data && <Spinner />}
        {data && data.pending.length === 0 && <p className="empty">No hay mensajes por enviar.</p>}
        {data?.pending.map((m) => <OutboxCard key={m.id} m={m} onChanged={reload} />)}

        {data && data.sent.length > 0 && (
          <section className="stack" aria-labelledby="g-sent">
            <h2 className="rmd-h" id="g-sent">Enviados hoy</h2>
            {data.sent.map((m) => (
              <article key={m.id} className="card outbox-sent">
                <div>
                  <p className="title">{m.name ?? phoneLabel(m.phone)}{m.order ? ` · ${m.order.code}` : ""}</p>
                  {m.sentAt && <p className="muted">{dateTime(m.sentAt)}</p>}
                </div>
                <div className="outbox-acts">
                  <a className="btn small ghost" {...waLink(m.phone, m.text)}>Abrir otra vez</a>
                  <button type="button" className="btn small ghost" onClick={() => void restore(m)}>No lo envié</button>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </>
  );
}
