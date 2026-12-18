"use client";
import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { dateOnly, formText, money, todayBogota } from "@/lib/format";
import type { Expense } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";

const CATEGORIES = ["Repuestos", "Insumos", "Herramientas", "Local", "Transporte", "Otros"];

export default function GastosPage() {
  const today = useMemo(() => todayBogota(), []);
  const monthStart = `${today.slice(0, 8)}01`;
  const { data, error, loading, reload } = useApi<Expense[]>(`/expenses?from=${monthStart}&to=${today}`);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const total = (data ?? []).reduce((a, e) => a + e.amount, 0);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    setFormError(null);
    try {
      await api("/expenses", {
        method: "POST",
        body: JSON.stringify({
          concept: formText(f, "concept"),
          amount: Number(formText(f, "amount").replace(/\D/g, "")),
          category: formText(f, "category") || undefined,
          spentAt: formText(f, "spentAt") || undefined,
          orderCode: formText(f, "orderCode").trim() || undefined,
        }),
      });
      form.reset();
      setOpen(false);
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar el gasto");
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const amount = Number(formText(f, "amount").replace(/\D/g, ""));
    setSaving(true);
    setEditError(null);
    try {
      await api(`/expenses/${id}`, { method: "PATCH", body: JSON.stringify({ concept: formText(f, "concept"), amount }) });
      setEditId(null);
      await reload();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "No se pudo guardar el cambio");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    try {
      await api(`/expenses/${id}`, { method: "DELETE" });
      setConfirmId(null);
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo borrar el gasto");
    }
  }

  return (
    <>
      <header className="topbar">
        <h1>Gastos</h1>
        <p className="sub">Este mes</p>
      </header>

      <div className="stack">
        <div className="card row between">
          <div>
            <div className="muted" style={{ fontSize: "0.8rem" }}>Total del mes</div>
            <div className="num" style={{ fontSize: "1.6rem", fontWeight: 700 }}>{money(total)}</div>
          </div>
          <button className="btn accent" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? "Cerrar" : "+ Nuevo gasto"}
          </button>
        </div>

        {open && (
          <form className="card stack" onSubmit={add}>
            {formError && <div className="error" role="alert">{formError}</div>}
            <label className="field">
              Concepto
              <input className="input" name="concept" placeholder="Ej. Tarjeta de control lavadora" required maxLength={120} />
            </label>
            <div className="grid2">
              <label className="field">
                Valor (COP)
                <input className="input" name="amount" inputMode="numeric" placeholder="45000" required />
              </label>
              <label className="field">
                Fecha
                <input className="input" name="spentAt" type="date" defaultValue={today} max={today} />
              </label>
            </div>
            <div className="grid2">
              <label className="field">
                Categoría
                <select className="input" name="category" defaultValue="">
                  <option value="">Sin categoría</option>
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                Equipo (opcional)
                <input className="input" name="orderCode" placeholder="A-05" maxLength={10} autoCapitalize="characters" />
              </label>
            </div>
            <button className="btn" disabled={busy}>{busy ? "Guardando…" : "Guardar gasto"}</button>
          </form>
        )}

        {error && <ErrorBox message={error} onRetry={reload} />}
        {!open && formError && <div className="error" role="alert">{formError}</div>}
        {loading && !data && <Spinner />}
        {data && data.length === 0 && <p className="empty">Todavía no hay gastos este mes.</p>}

        {data && data.length > 0 && (
          <section className="card">
            {data.map((x) =>
              editId === x.id ? (
                <form key={x.id} className="expense editing" onSubmit={(e) => saveEdit(e, x.id)}>
                  {editError && <div className="error" role="alert">{editError}</div>}
                  <label className="field">
                    Concepto
                    <input className="input" name="concept" defaultValue={x.concept} required maxLength={120} autoFocus />
                  </label>
                  <label className="field">
                    Valor (COP)
                    <input className="input" name="amount" inputMode="numeric" defaultValue={String(x.amount)} required />
                  </label>
                  <div className="row" style={{ gap: 8 }}>
                    <button className="btn small" disabled={saving}>{saving ? "Guardando…" : "Guardar"}</button>
                    <button type="button" className="btn small ghost" onClick={() => setEditId(null)}>Cancelar</button>
                  </div>
                </form>
              ) : (
                <div key={x.id} className="expense">
                  <div className="what">
                    <b>{x.concept}</b>
                    <span className="muted" style={{ fontSize: "0.85rem" }}>
                      {x.category ?? "Sin categoría"} · {dateOnly(x.spentAt)}
                      {x.orderCode && <> · <Link href={`/equipos/${x.orderId}`} className="code-link">Equipo {x.orderCode}</Link></>}
                    </span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <b className="num">{money(x.amount)}</b>
                    <div>
                      {confirmId === x.id ? (
                        <span className="row" style={{ justifyContent: "flex-end", gap: 6 }}>
                          <button className="btn small danger" onClick={() => remove(x.id)}>Borrar</button>
                          <button className="btn small ghost" onClick={() => setConfirmId(null)}>No</button>
                        </span>
                      ) : (
                        <span className="row" style={{ justifyContent: "flex-end", gap: 6 }}>
                          <button className="btn small ghost" onClick={() => { setEditError(null); setEditId(x.id); }} aria-label={`Editar ${x.concept}`}>
                            <Pencil size={14} aria-hidden /> Editar
                          </button>
                          <button className="btn small ghost icon" onClick={() => setConfirmId(x.id)} aria-label={`Borrar ${x.concept}`} title="Borrar">
                            <Trash2 size={16} aria-hidden />
                          </button>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ),
            )}
          </section>
        )}
      </div>
    </>
  );
}
