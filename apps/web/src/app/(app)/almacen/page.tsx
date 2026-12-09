"use client";
import { CheckCircle2, Minus, Plus, ScanBarcode, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { money, PAYMENT_LABEL, parsePesos, saleLabel } from "@/lib/format";
import type { PaymentMethod, Product, Sale } from "@/lib/types";
import { CameraButton, StockBadge, StoreNav } from "@/components/Store";

interface Line {
  product: Product;
  quantity: number;
  /** Precio por unidad que se va a cobrar (puede ser menor al de lista: descuento). */
  unitPrice: number;
}

const METHODS: PaymentMethod[] = ["CASH", "TRANSFER", "CARD", "OTHER"];

/**
 * Vender: el lector de códigos escribe en el campo y manda Enter; el producto entra a la venta (o suma uno si ya
 * estaba). Si lo escrito no es un código, se busca por nombre y se elige de la lista.
 */
export default function VenderPage() {
  const [lines, setLines] = useState<Line[]>([]);
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<Product[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Sale | null>(null);
  const scan = useRef<HTMLInputElement>(null);

  const add = useCallback((p: Product) => {
    setDone(null);
    setError(null);
    setResults(null);
    if (!p.active) return setError(`«${p.name}» está desactivado y no se puede vender.`);
    setLines((ls) => {
      const i = ls.findIndex((l) => l.product.id === p.id);
      if (i === -1) return [...ls, { product: p, quantity: 1, unitPrice: p.price }];
      return ls.map((l, j) => (j === i ? { ...l, quantity: l.quantity + 1 } : l));
    });
    setNotice(`Agregado: ${p.name}`);
    scan.current?.focus();
  }, []);

  const lookup = useCallback(
    async (raw: string) => {
      const value = raw.trim();
      if (!value) return;
      setNotice(null);
      setError(null);
      try {
        // Primero como código exacto (lo que manda el lector); si no existe, como búsqueda por nombre.
        add(await api<Product>(`/store/products/by-code/${encodeURIComponent(value)}`));
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) return setError(e instanceof Error ? e.message : "No se pudo buscar");
        const found = await api<Product[]>(`/store/products?q=${encodeURIComponent(value)}`).catch(() => []);
        if (found.length === 1) return add(found[0]);
        setResults(found);
        if (found.length === 0) setError(`No hay productos con «${value}». Regístralo en Productos.`);
      }
    },
    [add],
  );

  function onScan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // El campo se vacía ya, no cuando responde el servidor: si el lector manda otro código enseguida, no se pierde.
    const value = term;
    setTerm("");
    void lookup(value);
  }

  const setQty = (id: string, q: number) => setLines((ls) => ls.map((l) => (l.product.id === id ? { ...l, quantity: Math.max(1, Math.min(10_000, q)) } : l)));
  const setPrice = (id: string, p: number) => setLines((ls) => ls.map((l) => (l.product.id === id ? { ...l, unitPrice: p } : l)));
  const remove = (id: string) => setLines((ls) => ls.filter((l) => l.product.id !== id));

  const total = lines.reduce((s, l) => s + l.quantity * (Number.isFinite(l.unitPrice) ? l.unitPrice : 0), 0);
  const short = lines.filter((l) => l.quantity > l.product.stock);
  const badPrice = lines.some((l) => !Number.isFinite(l.unitPrice) || l.unitPrice < 0);

  async function charge() {
    setBusy(true);
    setError(null);
    try {
      const sale = await api<Sale>("/store/sales", {
        method: "POST",
        body: JSON.stringify({
          items: lines.map((l) => ({ productId: l.product.id, quantity: l.quantity, ...(l.unitPrice !== l.product.price && { unitPrice: l.unitPrice }) })),
          paymentMethod: method,
          note: note.trim() || null,
        }),
      });
      setDone(sale);
      setLines([]);
      setNote("");
      setMethod("CASH");
      setNotice(null);
      scan.current?.focus();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo registrar la venta");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <h1>Almacén</h1>
        <p className="sub">Venta de productos · cuentas aparte de las reparaciones</p>
      </header>

      <div className="stack">
        <StoreNav />

        <form className="card stack scan-card" onSubmit={onScan} role="search" aria-label="Agregar producto a la venta">
          <label className="field" htmlFor="scan">
            Escanea el código o escribe el nombre
          </label>
          <div className="row scanrow">
            <ScanBarcode size={20} aria-hidden className="muted" />
            <input
              id="scan"
              ref={scan}
              className="input"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Código de barras o nombre"
              autoComplete="off"
              autoFocus
              maxLength={80}
              enterKeyHint="search"
            />
            <button className="btn" disabled={!term.trim()}>Agregar</button>
            <CameraButton onCode={(c) => void lookup(c)} />
          </div>
          <p className="sr-only" role="status">{notice ?? ""}</p>
          {results && results.length > 1 && (
            <ul className="pick" aria-label="Elige el producto">
              {results.map((p) => (
                <li key={p.id}>
                  <button type="button" className="pick-row" onClick={() => add(p)} disabled={!p.active}>
                    <span className="what">
                      <b>{p.name}</b>
                      <span className="muted">{p.code}</span>
                    </span>
                    <span className="right">
                      <b className="num">{money(p.price)}</b>
                      <StockBadge stock={p.stock} low={p.lowStock} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>

        {error && <div className="error" role="alert">{error}</div>}
        {done && (
          <div className="card sale-done" role="status">
            <CheckCircle2 size={22} aria-hidden />
            <div>
              <b>Venta {saleLabel(done.number)} registrada</b>
              <div className="muted">
                {money(done.total)} · {PAYMENT_LABEL[done.paymentMethod]} · el inventario ya se descontó
              </div>
            </div>
          </div>
        )}

        {lines.length === 0 ? (
          !done && <p className="empty">La venta está vacía. Escanea un producto para empezar.</p>
        ) : (
          <section className="card" aria-label="Productos de la venta">
            {lines.map((l) => (
              <div key={l.product.id} className="cart-line">
                <div className="what">
                  <b>{l.product.name}</b>
                  <span className="muted">
                    {l.product.code} · <StockBadge stock={l.product.stock} low={l.product.lowStock} />
                  </span>
                  {l.quantity > l.product.stock && (
                    <span className="warn">Solo hay {l.product.stock}</span>
                  )}
                </div>
                <div className="qty" role="group" aria-label={`Cantidad de ${l.product.name}`}>
                  <button type="button" className="btn small ghost icon-n" onClick={() => setQty(l.product.id, l.quantity - 1)} aria-label="Uno menos" disabled={l.quantity <= 1}>
                    <Minus size={16} aria-hidden />
                  </button>
                  <input
                    className="input num"
                    inputMode="numeric"
                    aria-label="Cantidad"
                    value={l.quantity}
                    onChange={(e) => setQty(l.product.id, Number(e.target.value.replace(/\D/g, "")) || 1)}
                  />
                  <button type="button" className="btn small ghost icon-n" onClick={() => setQty(l.product.id, l.quantity + 1)} aria-label="Uno más">
                    <Plus size={16} aria-hidden />
                  </button>
                </div>
                <label className="price">
                  <span aria-hidden>Precio c/u</span>
                  <input
                    className="input num"
                    inputMode="numeric"
                    aria-label={`Precio por unidad de ${l.product.name}`}
                    value={Number.isFinite(l.unitPrice) ? String(l.unitPrice) : ""}
                    onChange={(e) => setPrice(l.product.id, parsePesos(e.target.value))}
                  />
                </label>
                <b className="num sub">{money(l.quantity * (Number.isFinite(l.unitPrice) ? l.unitPrice : 0))}</b>
                <button type="button" className="btn small ghost icon" onClick={() => remove(l.product.id)} aria-label={`Quitar ${l.product.name}`} title="Quitar">
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
            ))}
          </section>
        )}

        {lines.length > 0 && (
          <section className="card stack" aria-label="Cobrar">
            <div className="chips" role="group" aria-label="Medio de pago">
              {METHODS.map((m) => (
                <button key={m} type="button" className="chip" aria-pressed={method === m} onClick={() => setMethod(m)}>
                  {PAYMENT_LABEL[m]}
                </button>
              ))}
            </div>
            <label className="field">
              Nota (opcional)
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Ej. pagó con billete de 50 mil" />
            </label>
            <div className="row between total-row">
              <span>Total</span>
              <b className="num">{money(total)}</b>
            </div>
            {short.length > 0 && (
              <p className="warn" role="alert">
                No alcanza el inventario de {short.map((l) => `«${l.product.name}»`).join(", ")}. Ajusta la cantidad o registra una entrada en Productos.
              </p>
            )}
            <button className="btn accent big" onClick={charge} disabled={busy || short.length > 0 || badPrice}>
              {busy ? "Registrando…" : `Cobrar ${money(total)}`}
            </button>
            <button type="button" className="btn ghost" onClick={() => setLines([])} disabled={busy}>
              Vaciar la venta
            </button>
          </section>
        )}

        <p className="muted" style={{ fontSize: "0.85rem" }}>
          ¿No aparece un producto? <Link href="/almacen/productos">Regístralo en Productos</Link>. Las ventas del día están en <Link href="/almacen/ventas">Ventas</Link>.
        </p>
      </div>
    </>
  );
}
