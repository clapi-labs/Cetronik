"use client";
import { Printer } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { dateTime, formText, money, parsePesos, saleLabel, whoName } from "@/lib/format";
import type { Product, StockMovement } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import { CameraButton, StockBadge, StoreNav } from "@/components/Store";

const KIND_LABEL: Record<StockMovement["kind"], string> = {
  INITIAL: "Stock inicial",
  PURCHASE: "Entrada de mercancía",
  SALE: "Venta",
  VOID: "Venta anulada (vuelve)",
  ADJUSTMENT: "Ajuste",
};

export default function ProductoPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = useSearchParams().get("nuevo") === "1";
  const { data: p, error, reload } = useApi<Product>(`/store/products/${id}`);
  const moves = useApi<StockMovement[]>(`/store/products/${id}/movements`);
  const [editing, setEditing] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [stockMode, setStockMode] = useState<"PURCHASE" | "ADJUSTMENT">("PURCHASE");
  const [labels, setLabels] = useState(1);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      await Promise.all([reload(), moves.reload()]);
      setMsg({ ok: true, text: ok });
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "No se pudo guardar" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const price = parsePesos(formText(f, "price"));
    const cost = parsePesos(formText(f, "cost"));
    const minStock = parsePesos(formText(f, "minStock"));
    if (![price, cost, minStock].every(Number.isFinite)) return setMsg({ ok: false, text: "Precio, costo y «avisar con» deben ser números." });
    const done = await run(
      () =>
        api(`/store/products/${id}`, {
          method: "PATCH",
          body: JSON.stringify({
            code: (code ?? p!.code).trim(),
            name: formText(f, "name"),
            category: formText(f, "category") || null,
            description: formText(f, "description") || null,
            price,
            cost,
            minStock,
          }),
        }),
      "Cambios guardados.",
    );
    if (done) {
      setEditing(false);
      setCode(null);
    }
  }

  async function stock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const raw = formText(f, "quantity").trim();
    const quantity = (raw.startsWith("-") ? -1 : 1) * parsePesos(raw);
    if (!Number.isFinite(quantity) || quantity === 0) return setMsg({ ok: false, text: "Escribe cuántas unidades." });
    const unitCost = parsePesos(formText(f, "unitCost"));
    const body =
      stockMode === "PURCHASE"
        ? { kind: "PURCHASE", quantity, ...(Number.isFinite(unitCost) && { unitCost }), note: formText(f, "note") || null }
        : { kind: "ADJUSTMENT", quantity, note: formText(f, "note") };
    const ok = await run(() => api(`/store/products/${id}/stock`, { method: "POST", body: JSON.stringify(body) }), stockMode === "PURCHASE" ? "Entrada registrada." : "Ajuste registrado.");
    if (ok) form.reset();
  }

  const toggleActive = () => run(() => api(`/store/products/${id}`, { method: "PATCH", body: JSON.stringify({ active: !p!.active }) }), p!.active ? "Producto desactivado: ya no aparece al vender." : "Producto activado.");

  return (
    <>
      <header className="topbar">
        <Link href="/almacen/productos" className="muted" style={{ fontSize: "0.9rem" }}>← Productos</Link>
        <h1>{p?.name ?? "Producto"}</h1>
      </header>

      <div className="stack">
        <StoreNav />
        {error && <ErrorBox message={error} onRetry={reload} />}
        {!p && !error && <Spinner />}
        {isNew && p && !msg && <div className="notice" role="status">Producto registrado. Imprime su etiqueta si no traía código de barras.</div>}
        {msg && <div className={msg.ok ? "notice" : "error"} role={msg.ok ? "status" : "alert"}>{msg.text}</div>}

        {p && (
          <>
            <section className="card stack" aria-label="Resumen">
              <div className="row between">
                <div>
                  <div className="num" style={{ fontSize: "1.6rem", fontWeight: 700 }}>{money(p.price)}</div>
                  <div className="muted">Costo {money(p.cost)} · ganancia por unidad {money(p.price - p.cost)}</div>
                </div>
                {p.active ? <StockBadge stock={p.stock} low={p.lowStock} /> : <span className="stock">Desactivado</span>}
              </div>
              <div className="muted">
                {p.category ?? "Sin categoría"} · avisa con {p.minStock} o menos
                {p.description ? ` · ${p.description}` : ""}
              </div>
            </section>

            <section className="card stack" aria-label="Etiqueta" id="etiqueta">
              <h2>Código de barras</h2>
              {/* La API dibuja la etiqueta (EAN-13 o Code 128); se imprime y se pega en el producto o el estante. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="barcode" src={`/api/store/products/${p.id}/barcode.svg`} alt={`Código de barras ${p.code}`} />
              <div className="row" style={{ flexWrap: "wrap" }}>
                <label className="field inline">
                  Copias
                  <input className="input num" type="number" min={1} max={60} value={labels} onChange={(e) => setLabels(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} />
                </label>
                <button type="button" className="btn ghost" onClick={() => window.print()}>
                  <Printer size={16} aria-hidden /> Imprimir etiquetas
                </button>
              </div>
              <div className="print-labels" aria-hidden>
                {Array.from({ length: labels }, (_, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={`/api/store/products/${p.id}/barcode.svg`} alt="" />
                ))}
              </div>
            </section>

            <section className="card stack" aria-label="Inventario" id="inventario">
              <h2>Inventario</h2>
              <div className="chips" role="group" aria-label="Tipo de movimiento">
                <button type="button" className="chip" aria-pressed={stockMode === "PURCHASE"} onClick={() => setStockMode("PURCHASE")}>Entrada de mercancía</button>
                <button type="button" className="chip" aria-pressed={stockMode === "ADJUSTMENT"} onClick={() => setStockMode("ADJUSTMENT")}>Ajuste</button>
              </div>
              <form className="stack" onSubmit={stock} key={stockMode} aria-label={stockMode === "PURCHASE" ? "Entrada de mercancía" : "Ajuste de inventario"}>
                {stockMode === "PURCHASE" ? (
                  <>
                    <div className="grid2">
                      <label className="field">
                        Unidades que llegan
                        <input className="input" name="quantity" inputMode="numeric" required placeholder="10" />
                      </label>
                      <label className="field">
                        Costo por unidad
                        <input className="input" name="unitCost" inputMode="numeric" placeholder={String(p.cost)} />
                      </label>
                    </div>
                    <label className="field">
                      Nota (opcional)
                      <input className="input" name="note" maxLength={200} placeholder="Ej. factura del proveedor" />
                    </label>
                    <p className="muted" style={{ fontSize: "0.82rem" }}>El costo del producto queda en el promedio entre lo que había y lo que llega.</p>
                  </>
                ) : (
                  <>
                    <label className="field">
                      Diferencia (+ sobran, − faltan)
                      <input className="input" name="quantity" inputMode="text" required placeholder="-2" pattern="-?[0-9]+" />
                    </label>
                    <label className="field">
                      Motivo
                      <input className="input" name="note" required maxLength={200} placeholder="Ej. conteo físico, producto dañado" />
                    </label>
                  </>
                )}
                <button className="btn" disabled={busy}>{busy ? "Guardando…" : stockMode === "PURCHASE" ? "Registrar entrada" : "Registrar ajuste"}</button>
              </form>
            </section>

            <section className="card stack" aria-label="Datos del producto">
              <div className="row between">
                <h2>Datos</h2>
                {!editing && (
                  <button type="button" className="btn small ghost" onClick={() => setEditing(true)}>Editar</button>
                )}
              </div>
              {editing ? (
                <form className="stack" onSubmit={save}>
                  <label className="field">
                    Nombre
                    <input className="input" name="name" defaultValue={p.name} required maxLength={120} />
                  </label>
                  <div className="field">
                    <label htmlFor="edit-code">Código de barras</label>
                    <div className="row scanrow">
                      <input id="edit-code" className="input" value={code ?? p.code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} required maxLength={40} autoComplete="off" />
                      <CameraButton onCode={setCode} label="Leer el código con la cámara" />
                    </div>
                  </div>
                  <div className="grid2">
                    <label className="field">
                      Precio de venta
                      <input className="input" name="price" inputMode="numeric" defaultValue={String(p.price)} required />
                    </label>
                    <label className="field">
                      Costo por unidad
                      <input className="input" name="cost" inputMode="numeric" defaultValue={String(p.cost)} required />
                    </label>
                  </div>
                  <div className="grid2">
                    <label className="field">
                      Avisar con
                      <input className="input" name="minStock" inputMode="numeric" defaultValue={String(p.minStock)} required />
                    </label>
                    <label className="field">
                      Categoría
                      <input className="input" name="category" defaultValue={p.category ?? ""} maxLength={60} />
                    </label>
                  </div>
                  <label className="field">
                    Descripción
                    <input className="input" name="description" defaultValue={p.description ?? ""} maxLength={500} />
                  </label>
                  <div className="row">
                    <button className="btn" disabled={busy}>{busy ? "Guardando…" : "Guardar cambios"}</button>
                    <button type="button" className="btn ghost" onClick={() => (setEditing(false), setCode(null))}>Cancelar</button>
                  </div>
                </form>
              ) : (
                <dl className="facts">
                  <dt>Código</dt>
                  <dd className="num">{p.code}</dd>
                  <dt>Categoría</dt>
                  <dd>{p.category ?? "—"}</dd>
                  <dt>Stock</dt>
                  <dd className="num">{p.stock}</dd>
                </dl>
              )}
              <button type="button" className="btn small ghost" onClick={toggleActive} disabled={busy}>
                {p.active ? "Desactivar (ya no se vende)" : "Activar de nuevo"}
              </button>
            </section>

            <section className="card" aria-label="Movimientos">
              <h2>Movimientos</h2>
              {moves.error && <ErrorBox message={moves.error} onRetry={moves.reload} />}
              {moves.data && moves.data.length === 0 && <p className="muted">Sin movimientos todavía.</p>}
              {moves.data?.map((m) => (
                <div key={m.id} className="expense move">
                  <div className="what">
                    <b>
                      {KIND_LABEL[m.kind]}
                      {m.sale ? ` ${saleLabel(m.sale.number)}` : ""}
                    </b>
                    <span className="muted" style={{ fontSize: "0.85rem" }}>
                      {dateTime(m.at)}
                      {m.unitCost !== null && m.kind === "PURCHASE" ? ` · ${money(m.unitCost)} c/u` : ""}
                      {m.note ? ` · ${m.note}` : ""}
                      {whoName(m.actor) ? ` · ${whoName(m.actor)}` : ""}
                    </span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <b className={`num ${m.quantity < 0 ? "mv-out" : "mv-in"}`}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</b>
                    <div className="muted num" style={{ fontSize: "0.8rem" }}>quedan {m.stockAfter}</div>
                  </div>
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </>
  );
}
