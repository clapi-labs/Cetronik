"use client";
import { useRef, useState, type FormEvent } from "react";
import { Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { dateOnly, money } from "@/lib/format";
import { useCanEdit } from "@/lib/me";
import type { OrderDetail } from "@/lib/types";
import { MoneyInput } from "@/components/MoneyInput";

const QUICK = ["Repuesto", "Tarjeta", "Motor", "Domicilio", "Insumos"];

/**
 * Lo que se gastó en este equipo (repuestos y demás). Es interno: el cliente nunca lo ve. Sirve para saber la ganancia
 * real de cada reparación; cada costo también cuenta como gasto del negocio en la contabilidad. Se puede agregar en
 * cualquier etapa.
 */
export function OrderCosts({ o, onChanged }: { o: OrderDetail; onChanged: () => Promise<void> | void }) {
  const canEdit = useCanEdit();
  const [adding, setAdding] = useState(false);
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editConcept, setEditConcept] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const conceptRef = useRef<HTMLInputElement>(null);

  // Lo devuelto sin reparar no cobra nada: lo gastado ahí es pérdida. Antes de aprobar el precio todavía no hay ganancia que mostrar.
  const returned = o.events.some((e) => e.toStatus === "RETURN_READY");
  const price = returned ? 0 : o.finalPrice;
  const profit = price === null ? null : price - o.costTotal;
  const amountNum = Number(amount.replace(/\D/g, ""));

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      after?.();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  }

  function add(e: FormEvent) {
    e.preventDefault();
    const name = concept.trim() || "Repuesto";
    return run(
      () => api(`/orders/${o.id}/costs`, { method: "POST", body: JSON.stringify({ concept: name, amount: amountNum }) }),
      () => {
        setJustAdded(`${name} · ${money(amountNum)}`);
        setConcept("");
        setAmount("");
        conceptRef.current?.focus();
      },
    );
  }
  const save = (e: FormEvent, id: string) => {
    e.preventDefault();
    return run(
      () => api(`/orders/${o.id}/costs/${id}`, { method: "PATCH", body: JSON.stringify({ concept: editConcept.trim(), amount: Number(editAmount.replace(/\D/g, "")) }) }),
      () => setEditId(null),
    );
  };
  const remove = (id: string) => run(() => api(`/orders/${o.id}/costs/${id}`, { method: "DELETE" }), () => setConfirmId(null));

  return (
    <section className="card" aria-labelledby="costs-title">
      <h2 id="costs-title">Costos del equipo</h2>
      <p className="muted lock-note"><Lock size={13} aria-hidden /> Solo se ve aquí. El cliente nunca lo ve.</p>

      <div className="money3">
        <div>
          <span className="k">Precio</span>
          <b>{price === null ? "—" : money(price)}</b>
          <small>{price === null ? "sin aprobar" : returned ? "no se cobra" : "al cliente"}</small>
        </div>
        <div>
          <span className="k">Costos</span>
          <b>{o.costTotal ? money(o.costTotal) : "—"}</b>
          <small>{o.costs.length ? `${o.costs.length} ${o.costs.length === 1 ? "anotado" : "anotados"}` : "sin anotar"}</small>
        </div>
        <div>
          <span className="k">Ganancia</span>
          <b className={profit === null ? "" : profit < 0 ? "neg" : "ok"}>{profit === null ? "—" : money(profit)}</b>
          <small>{profit === null ? "al aprobar el precio" : profit < 0 ? "se perdió" : "real"}</small>
        </div>
      </div>

      {o.costs.length > 0 && (
        <div className="cost-list">
          {o.costs.map((c) =>
            editId === c.id ? (
              <form key={c.id} className="stack cost-edit" onSubmit={(e) => save(e, c.id)}>
                <label className="field">
                  ¿Qué fue?
                  <input className="input" value={editConcept} onChange={(e) => setEditConcept(e.target.value)} required maxLength={120} autoFocus />
                </label>
                <label className="field">
                  Valor
                  <MoneyInput value={editAmount} onChange={setEditAmount} required />
                </label>
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn small" disabled={busy || !editConcept.trim() || !Number(editAmount)}>{busy ? "Guardando…" : "Guardar"}</button>
                  <button type="button" className="btn small ghost" disabled={busy} onClick={() => setEditId(null)}>Cancelar</button>
                </div>
              </form>
            ) : (
              <div key={c.id} className="expense">
                <div className="what">
                  <b>{c.concept}</b>
                  <span className="muted" style={{ fontSize: "0.82rem" }}>{dateOnly(c.spentAt)}</span>
                </div>
                <div style={{ textAlign: "right" }}>
                  <b className="num">{money(c.amount)}</b>
                  {canEdit &&
                    (confirmId === c.id ? (
                      <span className="row" style={{ justifyContent: "flex-end", gap: 6, marginTop: 4 }}>
                        <button className="btn small danger" disabled={busy} onClick={() => remove(c.id)}>Quitar</button>
                        <button className="btn small ghost" disabled={busy} onClick={() => setConfirmId(null)}>No</button>
                      </span>
                    ) : (
                      <span className="row" style={{ justifyContent: "flex-end", gap: 4, marginTop: 4 }}>
                        <button className="btn small ghost icon-n" aria-label={`Editar ${c.concept}`} onClick={() => { setError(null); setEditConcept(c.concept); setEditAmount(String(c.amount)); setEditId(c.id); }}>
                          <Pencil size={16} aria-hidden />
                        </button>
                        <button className="btn small ghost icon" aria-label={`Quitar ${c.concept}`} onClick={() => setConfirmId(c.id)}>
                          <Trash2 size={16} aria-hidden />
                        </button>
                      </span>
                    ))}
                </div>
              </div>
            ),
          )}
        </div>
      )}

      {error && <div className="error" role="alert" style={{ marginTop: 10 }}>{error}</div>}

      {canEdit && !adding && (
        <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => { setError(null); setJustAdded(null); setAdding(true); }}>
          <Plus size={18} aria-hidden /> Agregar un costo
        </button>
      )}

      {canEdit && adding && (
        <form className="stack cost-add" onSubmit={add}>
          {justAdded && <p className="notice" role="status">Agregado: {justAdded}</p>}
          <div className="chips" role="group" aria-label="Qué fue">
            {QUICK.map((q) => (
              <button type="button" key={q} className="chip" aria-pressed={concept === q} onClick={() => setConcept(q)}>{q}</button>
            ))}
          </div>
          <label className="field">
            ¿Qué fue?
            <input ref={conceptRef} className="input" value={concept} onChange={(e) => setConcept(e.target.value)} maxLength={120} autoComplete="off" />
          </label>
          <label className="field">
            ¿Cuánto costó?
            <MoneyInput value={amount} onChange={setAmount} autoFocus required />
          </label>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn grow" disabled={busy || amountNum <= 0}>{busy ? "Guardando…" : "Agregar costo"}</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setAdding(false)}>Listo</button>
          </div>
        </form>
      )}
    </section>
  );
}
