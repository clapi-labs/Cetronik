"use client";
import { ChevronRight, Percent, Plus } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useIsOwner } from "@/lib/me";
import { money } from "@/lib/format";
import type { PriceItem } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import { MoneyInput } from "@/components/MoneyInput";
import { Sheet } from "@/components/Store";

/** Igual que en la API: los precios ajustados quedan en miles redondos. */
const adjusted = (price: number, percent: number) => Math.max(0, Math.round((price * (100 + percent)) / 100 / 1000) * 1000);
const when = (iso: string) => new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota" });
const depositLabel = (pct: number | null) => (!pct ? null : pct === 100 ? "Se paga por adelantado" : `Abono del ${pct} %`);

type Editing = { item: PriceItem | null; device: string };

/**
 * Lista de precios del taller: lo que se cobra por cada arreglo, agrupado por equipo. Al registrar un equipo se eligen
 * con botones y el precio se llena solo. Todos la ven; el dueño la cambia (un precio, un arreglo nuevo o subir todo un
 * porcentaje cuando cambian los precios del año).
 */
export default function PreciosPage() {
  const owner = useIsOwner();
  const { data, error, loading, reload } = useApi<PriceItem[]>("/price-list");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, PriceItem[]>();
    for (const p of data ?? []) map.set(p.device, [...(map.get(p.device) ?? []), p]);
    return [...map.entries()];
  }, [data]);
  const devices = groups.map(([d]) => d);

  const finish = (msg: string) => {
    setEditing(null);
    setAdjusting(false);
    setDone(msg);
    void reload();
  };

  return (
    <>
      <header className="topbar">
        <h1>Lista de precios</h1>
        <p className="sub">Lo que se cobra por cada arreglo. Al registrar un equipo, el precio se llena solo.</p>
      </header>

      <div className="stack">
        {done && <p className="notice" role="status">{done}</p>}
        {owner ? (
          <div className="price-acts">
            <button className="btn" onClick={() => (setDone(null), setEditing({ item: null, device: "" }))}>
              <Plus size={18} aria-hidden /> Agregar arreglo
            </button>
            <button className="btn ghost" disabled={!data?.length} onClick={() => (setDone(null), setAdjusting(true))}>
              <Percent size={18} aria-hidden /> Subir o bajar precios
            </button>
          </div>
        ) : (
          <p className="muted">Solo el dueño del negocio cambia la lista de precios.</p>
        )}

        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data && <Spinner />}
        {data && data.length === 0 && <p className="empty">La lista está vacía. {owner ? "Agrega el primer arreglo con «Agregar arreglo»." : ""}</p>}

        {groups.map(([device, items]) => (
          <section key={device} className="card price-group" aria-labelledby={`dev-${device}`}>
            <div className="row between">
              <h2 id={`dev-${device}`}>{device}</h2>
              {owner && (
                <button type="button" className="btn small ghost" onClick={() => (setDone(null), setEditing({ item: null, device }))} aria-label={`Agregar arreglo de ${device}`}>
                  <Plus size={14} aria-hidden /> Agregar
                </button>
              )}
            </div>
            <ul className="price-list">
              {items.map((p) => {
                const body = (
                  <>
                    <span className="what">
                      <b>{p.service}</b>
                      {depositLabel(p.depositPct) && <span className="muted">{depositLabel(p.depositPct)}</span>}
                    </span>
                    <b className="num">{money(p.price)}</b>
                    {owner && <ChevronRight size={18} aria-hidden className="muted" />}
                  </>
                );
                return (
                  <li key={p.id}>
                    {owner ? (
                      <button type="button" className="price-row" onClick={() => (setDone(null), setEditing({ item: p, device: p.device }))}>
                        {body}
                      </button>
                    ) : (
                      <div className="price-row">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {editing && <EditPrice editing={editing} devices={devices} onClose={() => setEditing(null)} onDone={finish} />}
      {adjusting && data && <AdjustPrices items={data} devices={devices} onClose={() => setAdjusting(false)} onDone={finish} />}
    </>
  );
}

/** Agregar un arreglo, o cambiar uno: nombre, equipo, precio y abono. También se borra desde aquí. */
function EditPrice({ editing, devices, onClose, onDone }: { editing: Editing; devices: string[]; onClose: () => void; onDone: (msg: string) => void }) {
  const { item } = editing;
  const [device, setDevice] = useState(editing.device);
  const [service, setService] = useState(item?.service ?? "");
  const [price, setPrice] = useState(item ? String(item.price) : "");
  const [deposit, setDeposit] = useState(item?.depositPct ? String(item.depositPct) : "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!device.trim()) return setFormError("Escribe el equipo, por ejemplo Ventilador.");
    if (!service.trim()) return setFormError("Escribe el arreglo, por ejemplo Mantenimiento y limpieza.");
    if (!price) return setFormError("Escribe el precio.");
    const pct = deposit.trim() ? Number(deposit) : null;
    if (pct !== null && (!Number.isInteger(pct) || pct < 1 || pct > 100)) return setFormError("El abono va de 1 a 100 %. Déjalo vacío si no pide abono.");
    setBusy(true);
    setFormError(null);
    try {
      const body = JSON.stringify({ device: device.trim(), service: service.trim(), price: Number(price), depositPct: pct });
      if (item) await api(`/price-list/${item.id}`, { method: "PATCH", body });
      else await api("/price-list", { method: "POST", body });
      onDone(item ? `Se guardó «${service.trim()}»: ${money(Number(price))}.` : `«${service.trim()}» quedó en la lista de ${device.trim()}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar");
      setBusy(false);
    }
  }

  async function remove() {
    if (!item) return;
    setBusy(true);
    setFormError(null);
    try {
      await api(`/price-list/${item.id}`, { method: "DELETE" });
      onDone(`Se quitó «${item.service}» de la lista.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo quitar");
      setBusy(false);
    }
  }

  return (
    <Sheet title={item ? "Cambiar precio" : "Agregar arreglo"} onClose={onClose}>
      <form className="stack" onSubmit={save} aria-label={item ? "Cambiar precio" : "Nuevo arreglo"} noValidate>
        {formError && <div className="error" role="alert">{formError}</div>}
        <label className="field">
          Equipo
          <input className="input" value={device} onChange={(e) => setDevice(e.target.value)} list="price-devices" maxLength={60} autoComplete="off" autoFocus={!editing.device} disabled={busy} />
          <datalist id="price-devices">
            {devices.map((d) => <option key={d} value={d} />)}
          </datalist>
        </label>
        <label className="field">
          Arreglo
          <input className="input" value={service} onChange={(e) => setService(e.target.value)} maxLength={120} autoComplete="off" autoFocus={!!editing.device && !item} placeholder="Ej. Mantenimiento y limpieza" disabled={busy} />
        </label>
        <label className="field">
          Precio
          <MoneyInput value={price} onChange={setPrice} autoFocus={!!item} disabled={busy} />
        </label>
        <label className="field">
          Abono antes de arreglarlo <span className="muted">(opcional, en %)</span>
          <input className="input num" value={deposit} onChange={(e) => setDeposit(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" placeholder="Sin abono" aria-describedby="deposit-help" disabled={busy} />
          <small id="deposit-help" className="muted">50 = la mitad. 100 = se paga por adelantado. Al registrar el equipo se llena solo.</small>
        </label>
        {item && <p className="muted" style={{ fontSize: "0.85rem", margin: 0 }}>Último cambio: {when(item.updatedAt)}.</p>}
        <button className="btn" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
        {item &&
          (confirmDelete ? (
            <div className="row" role="group" aria-label="Confirmar">
              <button type="button" className="btn danger" disabled={busy} onClick={remove}>Sí, quitar de la lista</button>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => setConfirmDelete(false)}>No</button>
            </div>
          ) : (
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setConfirmDelete(true)}>Quitar de la lista</button>
          ))}
        {item && <p className="muted" style={{ fontSize: "0.85rem", margin: 0 }}>Los equipos ya registrados conservan su precio: cambiar la lista solo vale para los nuevos.</p>}
      </form>
    </Sheet>
  );
}

/** Cuando cambian los precios del año: subir (o bajar) un porcentaje toda la lista o un equipo, viendo antes cómo queda. */
function AdjustPrices({ items, devices, onClose, onDone }: { items: PriceItem[]; devices: string[]; onClose: () => void; onDone: (msg: string) => void }) {
  const [direction, setDirection] = useState<1 | -1>(1);
  const [amount, setAmount] = useState("");
  const [device, setDevice] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const percent = direction * Number(amount || 0);
  const target = items.filter((p) => !device || p.device === device);

  async function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!percent) return setFormError("Escribe cuánto subir o bajar, en %.");
    setBusy(true);
    setFormError(null);
    try {
      await api("/price-list/adjust", { method: "POST", body: JSON.stringify({ percent, ...(device ? { device } : {}) }) });
      onDone(`${direction > 0 ? "Subieron" : "Bajaron"} ${Math.abs(percent)} % ${target.length === 1 ? "1 precio" : `${target.length} precios`}${device ? ` de ${device}` : ""}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudieron cambiar los precios");
      setBusy(false);
    }
  }

  return (
    <Sheet title="Subir o bajar precios" onClose={onClose}>
      <form className="stack" onSubmit={apply} aria-label="Subir o bajar precios" noValidate>
        {formError && <div className="error" role="alert">{formError}</div>}
        <div className="segmented" role="radiogroup" aria-label="Subir o bajar">
          <button type="button" role="radio" aria-checked={direction === 1} disabled={busy} onClick={() => setDirection(1)}>Subir</button>
          <button type="button" role="radio" aria-checked={direction === -1} disabled={busy} onClick={() => setDirection(-1)}>Bajar</button>
        </div>
        <label className="field">
          ¿Cuánto? (%)
          <input className="input num" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" placeholder="Ej. 10" autoFocus disabled={busy} />
        </label>
        <label className="field">
          ¿A qué precios?
          <select className="input" value={device} onChange={(e) => setDevice(e.target.value)} disabled={busy}>
            <option value="">Toda la lista ({items.length})</option>
            {devices.map((d) => <option key={d} value={d}>Solo {d}</option>)}
          </select>
        </label>
        {percent !== 0 && (
          <div className="adjust-preview" aria-live="polite">
            <p className="muted">Así quedan (redondeado a miles):</p>
            <ul>
              {target.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <span>{p.service}{device ? "" : ` · ${p.device}`}</span>
                  <span className="num"><s>{money(p.price)}</s> → <b>{money(adjusted(p.price, percent))}</b></span>
                </li>
              ))}
            </ul>
            {target.length > 6 && <p className="muted">y {target.length - 6} más.</p>}
          </div>
        )}
        <button className="btn" disabled={busy || !percent}>
          {busy ? "Cambiando…" : percent ? `${direction > 0 ? "Subir" : "Bajar"} ${Math.abs(percent)} % ${target.length === 1 ? "1 precio" : `${target.length} precios`}` : "Escribe el porcentaje"}
        </button>
      </form>
    </Sheet>
  );
}
