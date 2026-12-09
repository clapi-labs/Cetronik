"use client";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { formText, money, parsePesos } from "@/lib/format";
import type { Product } from "@/lib/types";
import { ErrorBox, Spinner } from "@/components/ui";
import { CameraButton, StockBadge, StoreNav } from "@/components/Store";

type Filter = "all" | "low" | "inactive";

export default function ProductosPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const { data, error, loading, reload } = useApi<Product[]>(`/store/products?all=1${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`);

  const all = useMemo(() => data ?? [], [data]);
  const active = all.filter((p) => p.active);
  const low = active.filter((p) => p.lowStock);
  const shown = filter === "low" ? low : filter === "inactive" ? all.filter((p) => !p.active) : active;
  const categories = useMemo(() => [...new Set(all.map((p) => p.category).filter((c): c is string => !!c))].sort(), [all]);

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
    <>
      <header className="topbar">
        <h1>Productos</h1>
        <p className="sub">Inventario del almacén</p>
      </header>

      <div className="stack">
        <StoreNav />

        <div className="card row between">
          <div>
            <div className="muted" style={{ fontSize: "0.8rem" }}>Productos activos</div>
            <div className="num" style={{ fontSize: "1.6rem", fontWeight: 700 }}>{active.length}</div>
          </div>
          <button className="btn accent" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? "Cerrar" : "+ Nuevo producto"}
          </button>
        </div>

        {open && (
          <form className="card stack" onSubmit={create} aria-label="Nuevo producto">
            {formError && <div className="error" role="alert">{formError}</div>}
            <label className="field">
              Nombre
              <input className="input" name="name" required maxLength={120} placeholder="Ej. Cargador USB-C 20 W" />
            </label>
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
                  placeholder="Escanéalo de la caja o déjalo vacío"
                  aria-describedby="code-help"
                />
                <CameraButton onCode={setCode} label="Leer el código con la cámara" />
              </div>
              <small id="code-help" className="muted">Si lo dejas vacío, se genera uno para imprimir la etiqueta.</small>
            </div>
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
                Stock inicial
                <input className="input" name="stock" inputMode="numeric" placeholder="0" />
              </label>
              <label className="field">
                Avisar con
                <input className="input" name="minStock" inputMode="numeric" placeholder="0" aria-describedby="min-help" />
              </label>
            </div>
            <small id="min-help" className="muted">«Avisar con»: cuando queden esas unidades o menos, sale como stock bajo.</small>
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
        )}

        <div className="field" role="search">
          <label htmlFor="product-search" className="sr-only">Buscar producto</label>
          <input id="product-search" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, código o categoría" maxLength={80} />
        </div>
        <div className="chips" role="group" aria-label="Filtro">
          {(
            [
              ["all", "Activos", active.length],
              ["low", "Stock bajo", low.length],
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
          <p className="empty">{q.trim() ? "Ningún producto coincide con la búsqueda." : filter === "low" ? "Nada por reponer: todo está por encima del mínimo." : filter === "inactive" ? "No hay productos desactivados." : "Todavía no hay productos. Registra el primero con «+ Nuevo producto»."}</p>
        )}
        {shown.length > 0 && (
          <ul className="card product-list" aria-label="Productos">
            {shown.map((p) => (
              <li key={p.id}>
                <Link href={`/almacen/productos/${p.id}`} className="product-row">
                  <span className="what">
                    <b>{p.name}</b>
                    <span className="muted">
                      {p.code}
                      {p.category ? ` · ${p.category}` : ""}
                    </span>
                  </span>
                  <span className="right">
                    <b className="num">{money(p.price)}</b>
                    {p.active ? <StockBadge stock={p.stock} low={p.lowStock} /> : <span className="stock">Desactivado</span>}
                  </span>
                  <ChevronRight size={18} aria-hidden className="muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
