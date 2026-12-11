"use client";
import { Barcode, Check, Minus, Plus, ScanLine, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { money, PAYMENT_LABEL, parsePesos, saleLabel } from "@/lib/format";
import type { PaymentMethod, Product, Sale } from "@/lib/types";
import { CameraButton, Sheet, StockBadge, StoreNav } from "@/components/Store";

interface Line {
  product: Product;
  quantity: number;
  /** Precio por unidad que se va a cobrar (puede ser menor al de lista: descuento). */
  unitPrice: number;
}
interface Flash {
  ok: boolean;
  text: string;
  /** Lo escaneado no existe: enlace para registrarlo con ese código (o nombre) ya puesto. */
  register?: string;
}
interface Done {
  sale: Sale;
  moves: { id: string; name: string; before: number; after: number }[];
}

const METHODS: PaymentMethod[] = ["CASH", "TRANSFER", "CARD", "OTHER"];

/**
 * Vender: el lector de códigos (USB o Bluetooth) escribe en el campo y manda Enter; el producto entra a la venta, o suma
 * uno si ya estaba, sin pasar de lo que hay en bodega. Si lo escrito no es un código, se busca por nombre. Al cobrar,
 * la API descuenta el inventario y la venta queda en Ventas; aquí se muestra cómo quedó cada producto.
 */
export default function VenderPage() {
  const [lines, setLines] = useState<Line[]>([]);
  // Copia síncrona de la venta: dos escaneos seguidos responden antes de que React vuelva a pintar.
  const linesRef = useRef<Line[]>([]);
  const [term, setTerm] = useState("");
  const [ready, setReady] = useState(false);
  const [results, setResults] = useState<Product[] | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const scan = useRef<HTMLInputElement>(null);

  const update = useCallback((next: Line[]) => {
    linesRef.current = next;
    setLines(next);
  }, []);

  // El aviso verde se va solo; el rojo se queda hasta el próximo escaneo, para que alcance a leerse.
  useEffect(() => {
    if (!flash?.ok) return;
    const t = setTimeout(() => setFlash(null), 3000);
    return () => clearTimeout(t);
  }, [flash]);

  const add = useCallback(
    (p: Product) => {
      setDone(null);
      setResults(null);
      if (!p.active) return setFlash({ ok: false, text: `«${p.name}» está desactivado y no se puede vender.` });
      const ls = linesRef.current;
      const inCart = ls.find((l) => l.product.id === p.id)?.quantity ?? 0;
      if (inCart + 1 > p.stock) return setFlash({ ok: false, text: p.stock === 0 ? `«${p.name}» está agotado.` : `De «${p.name}» solo hay ${p.stock} en bodega.` });
      update(inCart ? ls.map((l) => (l.product.id === p.id ? { ...l, product: p, quantity: l.quantity + 1 } : l)) : [...ls, { product: p, quantity: 1, unitPrice: p.price }]);
      setFlash({ ok: true, text: `+1 ${p.name} · quedarán ${p.stock - inCart - 1}` });
      scan.current?.focus();
    },
    [update],
  );

  const lookup = useCallback(
    async (raw: string) => {
      const value = raw.trim();
      if (!value) return;
      try {
        // Primero como código exacto (lo que manda el lector); si no existe, como búsqueda por nombre.
        add(await api<Product>(`/store/products/by-code/${encodeURIComponent(value)}`));
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) return setFlash({ ok: false, text: e instanceof Error ? e.message : "No se pudo buscar" });
        const found = await api<Product[]>(`/store/products?q=${encodeURIComponent(value)}`).catch(() => null);
        // Si la búsqueda falló no se puede decir que el producto no existe (ni invitar a registrarlo otra vez).
        if (!found) return setFlash({ ok: false, text: "No se pudo buscar. Inténtalo de nuevo." });
        if (found.length === 1) return add(found[0]);
        setResults(found.length ? found : null);
        setFlash(found.length ? null : { ok: false, text: `No hay productos con «${value}».`, register: value });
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

  const setQty = (id: string, q: number) => update(linesRef.current.map((l) => (l.product.id === id ? { ...l, quantity: Math.max(1, Math.min(10_000, q)) } : l)));
  const setPrice = (id: string, p: number) => update(linesRef.current.map((l) => (l.product.id === id ? { ...l, unitPrice: p } : l)));
  const remove = (id: string) => update(linesRef.current.filter((l) => l.product.id !== id));

  const total = lines.reduce((s, l) => s + l.quantity * (Number.isFinite(l.unitPrice) ? l.unitPrice : 0), 0);
  const units = lines.reduce((s, l) => s + l.quantity, 0);
  const short = lines.filter((l) => l.quantity > l.product.stock);
  const badPrice = lines.some((l) => !Number.isFinite(l.unitPrice) || l.unitPrice < 0);

  async function charge(method: PaymentMethod) {
    setBusy(true);
    setPayError(null);
    const sold = linesRef.current;
    try {
      const sale = await api<Sale>("/store/sales", {
        method: "POST",
        body: JSON.stringify({
          items: sold.map((l) => ({ productId: l.product.id, quantity: l.quantity, ...(l.unitPrice !== l.product.price && { unitPrice: l.unitPrice }) })),
          paymentMethod: method,
          note: note.trim() || null,
        }),
      });
      // Cómo quedó el inventario: lo que dice la API después de la venta (si no responde, la cuenta con lo que se sabía).
      const fresh = await Promise.all(sold.map((l) => api<Product>(`/store/products/${l.product.id}`).catch(() => null)));
      const moves = sold.map((l, i) => {
        const after = fresh[i]?.stock ?? l.product.stock - l.quantity;
        return { id: l.product.id, name: l.product.name, before: after + l.quantity, after };
      });
      setDone({ sale, moves });
      update([]);
      setNote("");
      setFlash(null);
      setCheckout(false);
      // El lector queda listo: si escanean el siguiente producto, empieza otra venta.
      setTimeout(() => scan.current?.focus(), 0);
    } catch (e) {
      setPayError(e instanceof Error ? e.message : "No se pudo registrar la venta");
    } finally {
      setBusy(false);
    }
  }

  function newSale() {
    setDone(null);
    scan.current?.focus();
  }

  return (
    <>
      <header className="topbar">
        <h1>Almacén</h1>
        <p className="sub">Venta de mostrador · cuentas aparte de las reparaciones</p>
      </header>

      <div className="stack">
        <StoreNav />

        <form className={`card scan-card${ready ? " ready" : ""}`} onSubmit={onScan} role="search" aria-label="Agregar producto a la venta">
          <div className="scan-row">
            <span className="scan-icon" aria-hidden>
              <Barcode size={22} />
            </span>
            <div className="scan-main">
              <label htmlFor="scan" className="scan-state">
                {ready ? (
                  <>
                    <i className="dot" aria-hidden /> Listo para escanear
                  </>
                ) : (
                  "Toca aquí para escanear"
                )}
              </label>
              <input
                id="scan"
                ref={scan}
                className="scan-input"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                onFocus={() => setReady(true)}
                onBlur={() => setReady(false)}
                placeholder="Código de barras o nombre"
                autoComplete="off"
                autoFocus
                maxLength={80}
                enterKeyHint="search"
              />
            </div>
            <CameraButton className="btn small ghost icon-n" onCode={(c) => void lookup(c)} />
          </div>
          {flash && (
            <div className={`flash ${flash.ok ? "ok" : "bad"}`} role={flash.ok ? "status" : "alert"}>
              {flash.ok ? <Check size={15} aria-hidden /> : <X size={15} aria-hidden />}
              <span>
                {flash.text}
                {flash.register && (
                  <>
                    {" "}
                    <Link href={`/almacen/productos?nuevo=${encodeURIComponent(flash.register)}`}>Registrarlo</Link>
                  </>
                )}
              </span>
            </div>
          )}
          {results && (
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

        {done ? (
          <Receipt done={done} onNew={newSale} />
        ) : lines.length === 0 ? (
          <div className="scan-empty">
            <ScanLine size={28} aria-hidden />
            <p>
              <b>Pasa el lector por el código de barras.</b>
              <br />
              Cada producto escaneado entra a la venta; si lo pasas otra vez, suma uno.
            </p>
          </div>
        ) : (
          <section className="card cart" aria-label="Productos de la venta">
            {lines.map((l) => (
              <div key={l.product.id} className="cart-line">
                <div className="what">
                  <b>{l.product.name}</b>
                  <span className="muted line-sub">
                    <PriceEdit line={l} onChange={(v) => setPrice(l.product.id, v)} />
                    {l.quantity > l.product.stock ? <span className="warn">Solo hay {l.product.stock}</span> : <span>· quedarán {l.product.stock - l.quantity}</span>}
                  </span>
                </div>
                <b className="num line-total">{money(l.quantity * (Number.isFinite(l.unitPrice) ? l.unitPrice : 0))}</b>
                <div className="stepper" role="group" aria-label={`Cantidad de ${l.product.name}`}>
                  {l.quantity === 1 ? (
                    <button type="button" onClick={() => remove(l.product.id)} aria-label={`Quitar ${l.product.name}`}>
                      <Trash2 size={16} aria-hidden />
                    </button>
                  ) : (
                    <button type="button" onClick={() => setQty(l.product.id, l.quantity - 1)} aria-label="Uno menos">
                      <Minus size={16} aria-hidden />
                    </button>
                  )}
                  <input inputMode="numeric" aria-label="Cantidad" value={l.quantity} onChange={(e) => setQty(l.product.id, Number(e.target.value.replace(/\D/g, "")) || 1)} />
                  <button type="button" onClick={() => setQty(l.product.id, l.quantity + 1)} aria-label="Uno más" disabled={l.quantity >= l.product.stock}>
                    <Plus size={16} aria-hidden />
                  </button>
                </div>
              </div>
            ))}
            <button type="button" className="btn small ghost cart-clear" onClick={() => (update([]), setFlash(null))}>
              Vaciar la venta
            </button>
          </section>
        )}

        {!done && short.length > 0 && (
          <p className="warn" role="alert">
            No alcanza el inventario de {short.map((l) => `«${l.product.name}»`).join(", ")}. Baja la cantidad o registra una entrada en Productos.
          </p>
        )}

        {!done && lines.length > 0 && (
          <div className="paybar">
            <div>
              <div className="paybar-sub">
                {units} {units === 1 ? "producto" : "productos"}
              </div>
              <div className="paybar-total num">{money(total)}</div>
            </div>
            <button className="btn" onClick={() => (setPayError(null), setCheckout(true))} disabled={short.length > 0 || badPrice}>
              Cobrar
            </button>
          </div>
        )}

        {!done && lines.length === 0 && (
          <p className="muted" style={{ fontSize: "0.85rem" }}>
            ¿No aparece un producto? <Link href="/almacen/productos?nuevo=">Regístralo en Productos</Link>.
          </p>
        )}
      </div>

      {checkout && (
        <Sheet title={`Cobrar ${money(total)}`} onClose={() => !busy && setCheckout(false)}>
          <p className="muted" style={{ fontSize: "0.86rem" }}>¿Cómo pagó? Al tocarlo se descuenta del inventario y la venta queda en Ventas.</p>
          <label className="field">
            Nota (opcional)
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Ej. pagó con billete de 50 mil" />
          </label>
          <div className="methods" role="group" aria-label="Medio de pago">
            {METHODS.map((m) => (
              <button key={m} type="button" className="btn ghost" onClick={() => void charge(m)} disabled={busy}>
                {PAYMENT_LABEL[m]}
              </button>
            ))}
          </div>
          {busy && <p className="muted" role="status">Registrando…</p>}
          {payError && <div className="error" role="alert">{payError}</div>}
        </Sheet>
      )}
    </>
  );
}

/** El precio se toca para cambiarlo (descuento); así no estorba en cada línea. */
function PriceEdit({ line, onChange }: { line: Line; onChange: (v: number) => void }) {
  const [edit, setEdit] = useState(false);
  const label = `Precio por unidad de ${line.product.name}`;
  if (edit || !Number.isFinite(line.unitPrice)) {
    return (
      <input
        className="price-in num"
        autoFocus={edit}
        inputMode="numeric"
        aria-label={label}
        value={Number.isFinite(line.unitPrice) ? String(line.unitPrice) : ""}
        onChange={(e) => onChange(parsePesos(e.target.value))}
        onBlur={() => setEdit(false)}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), setEdit(false))}
      />
    );
  }
  return (
    <button type="button" className="price-btn" onClick={() => setEdit(true)}>
      {money(line.unitPrice)} c/u{line.unitPrice < line.product.price && <em> · descuento</em>}
      <span className="sr-only">, cambiar el precio de {line.product.name}</span>
    </button>
  );
}

function Receipt({ done, onNew }: { done: Done; onNew: () => void }) {
  const { sale, moves } = done;
  return (
    <section className="card sale-done" role="status" aria-label="Venta registrada">
      <span className="ok-badge" aria-hidden>
        <Check size={26} />
      </span>
      <p className="done-title">Venta {saleLabel(sale.number)} registrada</p>
      <p className="muted done-sub">
        {money(sale.total)} · {PAYMENT_LABEL[sale.paymentMethod]}
      </p>
      <div className="moves">
        <div className="moves-h">Así quedó el inventario</div>
        {moves.map((m) => (
          <div key={m.id} className="move-row">
            <span>{m.name}</span>
            <span className="num">
              {m.before} → <b>{m.after}</b>
            </span>
          </div>
        ))}
      </div>
      <div className="row done-acts">
        <button type="button" className="btn" onClick={onNew}>
          <ScanLine size={16} aria-hidden /> Nueva venta
        </button>
        <Link className="btn ghost" href="/almacen/ventas">
          Ver en Ventas
        </Link>
      </div>
    </section>
  );
}
