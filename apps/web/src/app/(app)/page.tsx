"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useApi } from "@/lib/useApi";
import { daysLabel, daysSince, money, phoneLabel, STAGES, type Stage } from "@/lib/format";
import type { OrderSummary } from "@/lib/types";
import { Camera } from "lucide-react";
import { ErrorBox, Spinner, StatusBadge, Tape, UrgencyBadge } from "@/components/ui";
import { photoSrc } from "@/components/Photos";

type Filter = "all" | "urgent" | Stage | "closed";

export default function EquiposPage() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  // Espera a que se deje de escribir para no consultar en cada tecla.
  useEffect(() => {
    const t = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);

  const path = query ? `/orders?q=${encodeURIComponent(query)}` : filter === "closed" ? "/orders?status=DELIVERED" : "/orders";
  const { data, error, loading, reload } = useApi<OrderSummary[]>(path);

  const visible = useMemo(() => {
    if (!data) return [];
    if (query || filter === "all" || filter === "closed") return data;
    if (filter === "urgent") return data.filter((o) => o.urgency && o.urgency !== "SCHEDULED");
    const stage = STAGES.find((s) => s.id === filter)!;
    return data.filter((o) => stage.statuses.includes(o.status));
  }, [data, filter, query]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const o of query || filter === "closed" ? [] : (data ?? [])) {
      const stage = STAGES.find((s) => s.statuses.includes(o.status));
      if (stage) c[stage.id] = (c[stage.id] ?? 0) + 1;
    }
    return c;
  }, [data, filter, query]);

  const urgentCount = useMemo(() => (query || filter === "closed" ? 0 : (data ?? []).filter((o) => o.urgency && o.urgency !== "SCHEDULED").length), [data, query, filter]);

  return (
    <>
      <header className="topbar">
        <h1>Equipos</h1>
        <p className="sub">{query ? "Resultados de la búsqueda" : filter === "closed" ? "Entregados" : "Lo que hay en el taller"}</p>
      </header>

      <div className="stack">
        <input
          className="input"
          type="search"
          inputMode="search"
          placeholder="Buscar por código, nombre, celular o equipo"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Buscar equipos"
        />

        <div className="chips" role="group" aria-label="Filtrar por etapa">
          <button className="chip" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            Todos{!query && filter !== "closed" && data ? <span className="count">{data.length}</span> : null}
          </button>
          {urgentCount > 0 && (
            <button className="chip" aria-pressed={filter === "urgent"} onClick={() => setFilter("urgent")}>
              Urgentes<span className="count">{urgentCount}</span>
            </button>
          )}
          {STAGES.map((s) => (
            <button key={s.id} className="chip" aria-pressed={filter === s.id} onClick={() => setFilter(s.id)}>
              {s.label}
              {counts[s.id] ? <span className="count">{counts[s.id]}</span> : null}
            </button>
          ))}
          <button className="chip" aria-pressed={filter === "closed"} onClick={() => setFilter("closed")}>
            Entregados
          </button>
        </div>

        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data && <Spinner />}
        {data && visible.length === 0 && (
          <p className="empty">{query ? "No se encontró ningún equipo con esa búsqueda." : "No hay equipos en esta etapa."}</p>
        )}

        {visible.map((o) => (
          <Link key={o.id} href={`/equipos/${o.id}`} className={`card order${o.urgency === "OVERDUE" || o.urgency === "TODAY" ? " hot" : o.urgency === "SOON" ? " soon" : ""}`}>
            <div className="head2">
              <Tape code={o.code} />
              {o.coverPhotoId && (
                // eslint-disable-next-line @next/next/no-img-element -- la foto sale de la API con la sesión; el optimizador de Next no puede pedirla
                <img className="order-cover" src={photoSrc(o.coverPhotoId)} alt={`Foto del equipo ${o.code}`} loading="lazy" decoding="async" />
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="title">
                  {o.deviceType}
                  {o.brand ? ` · ${o.brand}` : ""}
                </div>
                <div className="meta">
                  {o.customerName} · <span className="nowrap">{phoneLabel(o.customerPhone)}</span>
                </div>
              </div>
            </div>
            <div className="foot2">
              <StatusBadge status={o.status} />
              <UrgencyBadge neededBy={o.neededBy} urgency={o.urgency} />
              <span>Recibido {daysLabel(daysSince(o.receivedAt))}</span>
              {o.photoCount > 0 && (
                <span className="nowrap"><Camera size={12} aria-hidden style={{ verticalAlign: "-1px" }} /> {o.photoCount} {o.photoCount === 1 ? "foto" : "fotos"}</span>
              )}
              {o.depositAmount ? (
                <span className={`dep ${o.depositPaid ? "ok" : "pending"}`}>
                  Abono {money(o.depositAmount)} · {o.depositPaid ? "recibido" : "pendiente"}
                </span>
              ) : null}
              {o.finalPrice ? <span className="num">Total {money(o.finalPrice)}</span> : null}
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
