"use client";
import { Barcode, ChevronRight, PackagePlus, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useIsOwner } from "@/lib/me";
import { formText, money, parsePesos } from "@/lib/format";
import type { Product } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import { CameraButton, Sheet, StockBar, StoreNav } from "@/components/Store";

type Filter = "all" | "low" | "inactive";
/** Lo que se escaneó en Vender y no existía: si parece un código va al código; si no, al nombre. */
const looksLikeCode = (s: string) => /\d/.test(s) && !/\s/.test(s);

export default function ProductosPage() {
  const owner = useIsOwner();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<{ code: string; name: string } | null>(null);
  const { data, error, loading, reload } = useApi<Product[]>(`/store/products?all=1${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`);

  // /almacen/productos?nuevo=<código o nombre>: desde Vender, cuando el lector leyó algo que no está registrado.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("nuevo");
    if (wanted === null) return;
    const v = wanted.trim();
    setOpen(looksLikeCode(v) ? { code: v, name: "" } : { code: "", name: v });
  }, []);

  const all = useMemo(() => data ?? [], [data]);
  const active = all.filter((p) => p.active);
  const low = active.filter((p) => p.lowStock);
  const shown = filter === "low" ? low : filter === "inactive" ? all.filter((p) => !p.active) : active;
  const categories = useMemo(() => [...new Set(all.map((p) => p.category).filter((c): c is string => !!c))].sort(), [all]);
  const valueAtCost = active.reduce((s, p) => s + p.stock * p.cost, 0);

  return (
    <>
      <header className="topbar">
        <h1>Productos</h1>
        <p className="sub">Inventario del almacén</p>
      </header>

      <div className="stack">
        <StoreNav />

        {data && !q.trim() && (
          <div className={`kpis${owner ? "" : " two"}`}>
            <div>
              <b className="num">{active.length}</b>
              <span>productos</span>
            </div>
            <div className={low.length ? "warn" : ""}>
              <b className="num">{low.length}</b>
              <span>por reponer</span>
            </div>
            {owner && (
              <div>
                <b className="num">{money(valueAtCost)}</b>
                <span>en bodega, a costo</span>
              </div>
            )}
          </div>
        )}

        <button className="btn" onClick={() => setOpen({ code: "", name: "" })}>
          <PackagePlus size={18} aria-hidden /> Registrar producto
        </button>

        <label className="search" role="search">
          <Search size={16} aria-hidden />
          <span className="sr-only">Buscar producto</span>
          <input id="product-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, código o categoría" maxLength={80} />
        </label>
        <div className="chips" role="group" aria-label="Filtro">
          {(
            [
              ["all", "Activos", active.length],
              ["low", "Por reponer", low.length],
              ["inactive", "Desactivados", all.length - active.length],
            ] as const
          ).map(([id, label, n]) => (
            <button key={id} className="chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
              <span className="count">{n}</span>
            </button>
          ))}
        </div>

        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data && <Spinner />}
        {data && shown.length === 0 && (
          <p className="empty">{q.trim() ? "Ningún producto coincide con la búsqueda." : filter === "low" ? "Nada por reponer: todo está por encima del mínimo." : filter === "inactive" ? "No hay productos desactivados." : "Todavía no hay productos. Registra el primero con «Registrar producto»."}</p>
        )}
        {shown.length > 0 && (
          <ul className="prod-list" aria-label="Productos">
            {shown.map((p) => (
              <li key={p.id} className="card prod">
                <Link href={`/almacen/productos/${p.id}`} className="prod-head">
                  <span className="what">
                    <b>{p.name}</b>
                    <span className="muted">
                      {p.category ? `${p.category} · ` : ""}
                      <span className="num">{p.code}</span>
                    </span>
                  </span>
                  <b className="num prod-price">{money(p.price)}</b>
                  <ChevronRight size={18} aria-hidden className="muted" />
                </Link>
                {p.active ? <StockBar stock={p.stock} min={p.minStock} low={p.lowStock} /> : <span className="stock">Desactivado</span>}
                {p.active && (
                  <div className="prod-acts">
                    <Link className="btn small ghost" href={`/almacen/productos/${p.id}#inventario`} aria-label={`Registrar entrada de ${p.name}`}>
                      <Plus size={14} aria-hidden /> Entrada
                    </Link>
                    <Link className="btn small ghost" href={`/almacen/productos/${p.id}#etiqueta`} aria-label={`Etiqueta de ${p.name}`}>
                      <Barcode size={14} aria-hidden /> Etiqueta
                    </Link>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {open && <NewProduct initial={open} categories={categories} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Registrar a mano: lo mínimo para vender (nombre, precio, cuántos llegaron) y el código si la caja trae uno. */
function NewProduct({ initial, categories, onClose }: { initial: { code: string; name: string }; categories: string[]; onClose: () => void }) {
  const router = useRouter();
  const [code, setCode] = useState(initial.code);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const num = (name: string) => parsePesos(formText(f, name));
    const price = num("price");
    const cost = num("cost");
    if (!Number.isFinite(price) || !Number.isFinite(cost)) return setFormError("Escribe el precio de venta y el costo en pesos.");
    setBusy(true);
    setFormError(null);
    try {
      const stock = num("stock");
      const minStock = num("minStock");
      const p = await api<Product>("/store/products", {
        method: "POST",
        body: JSON.stringify({
          code: code.trim() || null,
          name: formText(f, "name"),
          category: formText(f, "category") || null,
          description: formText(f, "description") || null,
          price,
          cost,
          stock: Number.isFinite(stock) ? stock : 0,
          minStock: Number.isFinite(minStock) ? minStock : 0,
        }),
      });
      router.push(`/almacen/productos/${p.id}?nuevo=1`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar el producto");
      setBusy(false);
    }
  }

  return (
    <Sheet title="Registrar producto" onClose={onClose}>
      <form className="stack" onSubmit={create} aria-label="Nuevo producto">
        {formError && <div className="error" role="alert">{formError}</div>}
        <div className="field">
          <label htmlFor="new-code">Código de barras</label>
          <div className="row scanrow">
            <input
              id="new-code"
              className="input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              // El lector termina con Enter: aquí no debe enviar el formulario a medio llenar.
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              maxLength={40}
              autoComplete="off"
              autoFocus={!initial.code}
              placeholder="Pasa el lector por la caja"
              aria-describedby="code-help"
            />
            <CameraButton onCode={setCode} label="Leer el código con la cámara" />
          </div>
          <small id="code-help" className="muted">Si no trae código, déjalo vacío: se genera uno y le imprimes la etiqueta.</small>
        </div>
        <label className="field">
          Nombre
          <input className="input" name="name" required maxLength={120} defaultValue={initial.name} autoFocus={!!initial.code} placeholder="Ej. Cargador USB-C 20 W" />
        </label>
        <div className="grid2">
          <label className="field">
            Precio de venta
            <input className="input" name="price" inputMode="numeric" required placeholder="25000" />
          </label>
          <label className="field">
            Costo por unidad
            <input className="input" name="cost" inputMode="numeric" required placeholder="12000" />
          </label>
        </div>
        <div className="grid2">
          <label className="field">
            Cantidad que llegó
            <input className="input" name="stock" inputMode="numeric" placeholder="0" />
          </label>
          <label className="field">
            Avisar cuando queden
            <input className="input" name="minStock" inputMode="numeric" placeholder="0" aria-describedby="min-help" />
          </label>
        </div>
        <small id="min-help" className="muted">Con esas unidades o menos, sale en «Por reponer».</small>
        <label className="field">
          Categoría (opcional)
          <input className="input" name="category" maxLength={60} list="categories" placeholder="Ej. Cargadores" />
          <datalist id="categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="field">
          Descripción (opcional)
          <input className="input" name="description" maxLength={500} />
        </label>
        <button className="btn" disabled={busy}>{busy ? "Guardando…" : "Guardar producto"}</button>
      </form>
    </Sheet>
  );
}
