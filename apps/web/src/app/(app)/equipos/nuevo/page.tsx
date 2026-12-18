"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Camera, CalendarDays, ChevronDown, Images, PackageOpen, UserRound, Wallet, X } from "lucide-react";
import { api } from "@/lib/api";
import { addDays, dayLabel, money, todayBogota } from "@/lib/format";
import { useCanEdit } from "@/lib/me";
import { MAX_PHOTOS, preparePhoto } from "@/components/Photos";
import { MoneyInput } from "@/components/MoneyInput";

/** Vacío = no se manda: la API trata lo que falta como «sin dato». */
const opt = (v: string) => v.trim() || undefined;

/** Países más comunes; «Otro país» deja escribir el número completo con su «+». */
const COUNTRIES = [
  { code: "+57", name: "Colombia" },
  { code: "+58", name: "Venezuela" },
  { code: "+593", name: "Ecuador" },
  { code: "+51", name: "Perú" },
  { code: "+507", name: "Panamá" },
  { code: "+56", name: "Chile" },
  { code: "+54", name: "Argentina" },
  { code: "+52", name: "México" },
  { code: "+1", name: "EE. UU." },
  { code: "+34", name: "España" },
];
const OTHER_COUNTRY = "other";

const OTHER_DEVICE = "Otros";
const DEVICES = ["Freidora eléctrica", "Ventilador", "Licuadora", "Olla arrocera", "Horno microondas", OTHER_DEVICE];
/** Fallas comunes en estos aparatos: tocar una la agrega al texto. */
const FAULTS = ["No enciende", "Hace ruido", "No calienta", "No gira", "Se apaga solo", "Huele a quemado"];

/** Una fila que se abre para lo opcional: cerrada es una sola línea que resume lo que ya se llenó. */
function More({ icon, title, summary, open, onToggle, children }: { icon: ReactNode; title: string; summary: string; open: boolean; onToggle: (open: boolean) => void; children: ReactNode }) {
  return (
    <details className="more" open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>
        <span className="ico" aria-hidden>{icon}</span>
        <span className="txt">
          <b>{title}</b>
          <small>{summary}</small>
        </span>
        <ChevronDown size={20} className="chev" aria-hidden />
      </summary>
      <div className="more-body stack">{children}</div>
    </details>
  );
}

/**
 * Registrar un equipo nuevo. Es el único lugar donde se registran equipos. Pensado para el celular y la tablet:
 * lo obligatorio es corto y se toca más de lo que se escribe (equipo y falla con atajos); lo opcional queda recogido
 * en filas y el botón de registrar siempre está a la mano, abajo. Al guardar, el cliente recibe el aviso con su código.
 * Las fotos se toman (o se eligen) aquí mismo y se suben justo después de crear el equipo.
 */
export default function NuevoEquipoPage() {
  const router = useRouter();
  const canEdit = useCanEdit();
  const today = useMemo(() => todayBogota(), []);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("+57");
  const [device, setDevice] = useState("");
  const [otherDevice, setOtherDevice] = useState("");
  const [fault, setFault] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [accessories, setAccessories] = useState("");
  const [byOther, setByOther] = useState(false);
  const [otherName, setOtherName] = useState("");
  const [otherPhone, setOtherPhone] = useState("");
  const [price, setPrice] = useState("");
  const [priceAccepted, setPriceAccepted] = useState(true);
  const [deposit, setDeposit] = useState("");
  const [depositPaid, setDepositPaid] = useState(true);
  const [neededBy, setNeededBy] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [created, setCreated] = useState<{ id: string; code: string } | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const errorBox = useRef<HTMLDivElement>(null);

  // Las vistas previas son direcciones temporales del navegador: se liberan al salir.
  const latest = useRef(photos);
  latest.current = photos;
  useEffect(() => () => latest.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  // El aviso queda arriba y el botón abajo: al aparecer un error se lleva a la vista.
  useEffect(() => {
    if (error) errorBox.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [error]);

  const locked = busy || !!created;
  const deviceType = device === OTHER_DEVICE ? otherDevice.trim() : device;
  const priceNum = Number(price.replace(/\D/g, ""));
  const depositNum = Number(deposit.replace(/\D/g, ""));
  const toggle = (k: string) => (o: boolean) => setOpen((p) => (p[k] === o ? p : { ...p, [k]: o }));

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const room = MAX_PHOTOS - photos.length;
    setError(files.length > room ? `Máximo ${MAX_PHOTOS} fotos por equipo.` : null);
    setPhotos((prev) => [...prev, ...files.slice(0, Math.max(0, room)).map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  }
  function dropPhoto(i: number) {
    setPhotos((prev) => {
      URL.revokeObjectURL(prev[i].url);
      return prev.filter((_, j) => j !== i);
    });
  }
  const addFault = (f: string) => setFault((cur) => (cur.includes(f) ? cur : cur.trim() ? `${cur.trim().replace(/[.,;]$/, "")}. ${f}` : f));

  /** Lo que falta, dicho como lo diría una persona; abre la fila escondida si el problema está ahí. */
  /** Colombia va como se escribe; otro país se manda con su código, salvo que ya lo traiga con «+» o «00». */
  function phoneToSend(): string {
    const p = phone.trim();
    if (country === OTHER_COUNTRY || country === "+57" || /^(\+|00)/.test(p)) return p;
    return `${country}${p.replace(/\D/g, "").replace(/^0+/, "")}`;
  }

  function problem(): string | null {
    if (!name.trim()) return "Escribe el nombre del cliente.";
    if (!phone.trim()) return "Escribe el celular del cliente.";
    if (country === OTHER_COUNTRY && !/^(\+|00)/.test(phone.trim())) return "Escribe el número con el código del país, por ejemplo +34 600 123 456.";
    if (!deviceType) return device === OTHER_DEVICE ? "Escribe qué equipo es." : "Elige qué equipo es.";
    if (!fault.trim()) return "Cuenta qué falla tiene.";
    if (byOther && !otherName.trim()) {
      setOpen((p) => ({ ...p, other: true }));
      return "Escribe el nombre de quien trae el equipo.";
    }
    return null;
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (created) return;
    const bad = problem();
    if (bad) {
      setError(bad);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const order = await api<{ id: string; code: string }>("/orders", {
        method: "POST",
        body: JSON.stringify({
          customerName: name.trim(),
          customerPhone: phoneToSend(),
          deviceType,
          brand: opt(brand),
          model: opt(model),
          fault: fault.trim(),
          accessories: opt(accessories),
          ...(byOther ? { deliveredByName: opt(otherName), deliveredByPhone: opt(otherPhone) } : {}),
          ...(priceNum ? { price: priceNum, priceAccepted } : {}),
          ...(depositNum ? { depositAmount: depositNum, depositPaid } : {}),
          neededBy: opt(neededBy),
          // Sin marcar no se manda: solo vale si ese cliente ya había autorizado antes (lo decide la API).
        }),
      });
      setCreated(order);
      // El equipo ya existe: si una foto falla no se vuelve a registrar, se avisa y se sube desde su detalle.
      const problems: string[] = [];
      for (const p of photos) {
        try {
          await api(`/orders/${order.id}/photos`, { method: "POST", body: JSON.stringify({ imageBase64: await preparePhoto(p.file) }) });
        } catch (err) {
          problems.push(err instanceof Error ? err.message : "No se pudo subir una foto");
        }
      }
      if (problems.length) {
        setError(`El equipo se registró con el código ${order.code}, pero ${problems.length === 1 ? "una foto no se pudo subir" : "algunas fotos no se pudieron subir"}: ${problems.join(" · ")}`);
        setBusy(false);
        return;
      }
      router.push(`/equipos/${order.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el equipo");
      setBusy(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <Link href="/" className="muted back">← Equipos</Link>
        <h1>Nuevo equipo</h1>
      </header>

      {!canEdit ? (
        <p className="empty">Tu usuario es de solo lectura: no puede registrar equipos.</p>
      ) : (
        <form className="reg" onSubmit={submit} noValidate>
          {error && <div ref={errorBox} className="error" role="alert">{error}</div>}
          {created && (
            <p className="notice" role="status">
              Equipo {created.code} registrado. <Link href={`/equipos/${created.id}`}>Ir al equipo</Link> para ver el código y subir las fotos que faltan.
            </p>
          )}

          <section className="card" aria-labelledby="q-client">
            <h2 className="q" id="q-client">¿De quién es?</h2>
            <div className="stack cols">
              <label className="field">
                Nombre
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" autoCapitalize="words" enterKeyHint="next" disabled={locked} />
              </label>
              <label className="field">
                Celular
                <span className="phone-row">
                  {/* Cerrado solo muestra el código (+57); la lista, al abrirla, trae el nombre de cada país. */}
                  <span className="cc-wrap">
                    <span className="input cc-show" aria-hidden>
                      {country === OTHER_COUNTRY ? "Otro" : country}
                      <ChevronDown size={16} />
                    </span>
                    <select className="cc-sel" value={country} onChange={(e) => setCountry(e.target.value)} aria-label="País del celular" disabled={locked}>
                      {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.code} {c.name}</option>)}
                      <option value={OTHER_COUNTRY}>Otro país</option>
                    </select>
                  </span>
                  <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" maxLength={22} autoComplete="off" enterKeyHint="next" aria-label={country === OTHER_COUNTRY ? "Número con código del país" : "Número de celular"} disabled={locked} />
                </span>
                {country === OTHER_COUNTRY && <small className="muted">Empieza con el código del país, por ejemplo +34 600 123 456.</small>}
              </label>
            </div>
          </section>

          <section className="card" aria-labelledby="q-device">
            <h2 className="q" id="q-device">¿Qué equipo es?</h2>
            <div className="stack">
              <div className="pick" role="group" aria-label="Tipo de equipo">
                {DEVICES.map((d) => (
                  <button type="button" key={d} aria-pressed={device === d} disabled={locked} onClick={() => setDevice(device === d ? "" : d)}>{d}</button>
                ))}
              </div>
              {device === OTHER_DEVICE && (
                <label className="field">
                  ¿Cuál?
                  <input className="input" value={otherDevice} onChange={(e) => setOtherDevice(e.target.value)} maxLength={60} autoFocus disabled={locked} />
                </label>
              )}
              <label className="field">
                ¿Qué falla tiene?
                <textarea className="input" value={fault} onChange={(e) => setFault(e.target.value)} maxLength={500} rows={2} disabled={locked} />
              </label>
              <div className="pick small" role="group" aria-label="Fallas frecuentes">
                {FAULTS.map((f) => (
                  <button type="button" key={f} disabled={locked} onClick={() => addFault(f)}>{f}</button>
                ))}
              </div>
            </div>
          </section>

          <section className="card" aria-labelledby="q-price">
            <h2 className="q" id="q-price">Precio <span className="muted">(opcional)</span></h2>
            <div className="stack">
              <label className="field">
                ¿Cuánto se le cobra al cliente?
                <MoneyInput value={price} onChange={setPrice} disabled={locked} />
              </label>
              {priceNum > 0 && (
                <div className="segmented" role="radiogroup" aria-label="Respuesta del cliente al precio">
                  <button type="button" role="radio" aria-checked={priceAccepted} disabled={locked} onClick={() => setPriceAccepted(true)}>Ya aceptó</button>
                  <button type="button" role="radio" aria-checked={!priceAccepted} disabled={locked} onClick={() => setPriceAccepted(false)}>Falta su respuesta</button>
                </div>
              )}
            </div>
          </section>

          <section className="card" aria-labelledby="q-photos">
            <h2 className="q" id="q-photos">Fotos <span className="muted">(opcional, hasta {MAX_PHOTOS})</span></h2>
            {photos.length > 0 && (
              <div className="photo-grid" style={{ marginBottom: 12 }}>
                {photos.map((p, i) => (
                  <div key={p.url} className="photo-pick">
                    {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local de un archivo aún sin subir */}
                    <img src={p.url} alt={`Foto ${i + 1} del equipo`} />
                    <button type="button" onClick={() => dropPhoto(i)} disabled={locked} aria-label={`Quitar la foto ${i + 1}`}>
                      <X size={16} aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="photo-actions">
              <button type="button" className="btn ghost" disabled={locked || photos.length >= MAX_PHOTOS} onClick={() => camera.current?.click()}>
                <Camera size={20} aria-hidden /> Tomar foto
              </button>
              <button type="button" className="btn ghost" disabled={locked || photos.length >= MAX_PHOTOS} onClick={() => gallery.current?.click()}>
                <Images size={20} aria-hidden /> Galería
              </button>
            </div>
            {/* En el celular «capture» abre la cámara trasera; en el computador abre el selector de archivos. */}
            <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} aria-label="Tomar foto del equipo" />
            <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp,image/*" multiple hidden onChange={pick} aria-label="Elegir fotos del equipo" />
          </section>

          <section className="card more-card" aria-label="Datos opcionales">
            <More icon={<PackageOpen size={20} />} title="Marca, modelo y más" summary={[brand, model, accessories].filter((x) => x.trim()).join(" · ") || "Opcional"} open={!!open.device} onToggle={toggle("device")}>
              <div className="grid2">
                <label className="field">
                  Marca
                  <input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={60} disabled={locked} />
                </label>
                <label className="field">
                  Modelo
                  <input className="input" value={model} onChange={(e) => setModel(e.target.value)} maxLength={60} disabled={locked} />
                </label>
              </div>
              <label className="field">
                Accesorios que deja
                <input className="input" value={accessories} onChange={(e) => setAccessories(e.target.value)} maxLength={200} disabled={locked} />
              </label>
            </More>

            <More icon={<Wallet size={20} />} title="Abono" summary={depositNum ? `${money(depositNum)} · ${depositPaid ? "recibido" : "pendiente"}` : "Sin abono"} open={!!open.deposit} onToggle={toggle("deposit")}>
              <label className="field">
                ¿Cuánto dejó?
                <MoneyInput value={deposit} onChange={setDeposit} disabled={locked} />
              </label>
              {depositNum > 0 && (
                <div className="segmented" role="radiogroup" aria-label="Estado del abono">
                  <button type="button" role="radio" aria-checked={depositPaid} disabled={locked} onClick={() => setDepositPaid(true)}>Recibido</button>
                  <button type="button" role="radio" aria-checked={!depositPaid} disabled={locked} onClick={() => setDepositPaid(false)}>Pendiente</button>
                </div>
              )}
            </More>

            <More icon={<CalendarDays size={20} />} title="¿Para cuándo lo necesita?" summary={neededBy ? dayLabel(neededBy) : "Sin fecha límite"} open={!!open.date} onToggle={toggle("date")}>
              <div className="pick small" role="group" aria-label="Fecha límite">
                <button type="button" aria-pressed={neededBy === today} disabled={locked} onClick={() => setNeededBy(neededBy === today ? "" : today)}>Hoy</button>
                <button type="button" aria-pressed={neededBy === addDays(today, 1)} disabled={locked} onClick={() => setNeededBy(neededBy === addDays(today, 1) ? "" : addDays(today, 1))}>Mañana</button>
                <button type="button" aria-pressed={neededBy === addDays(today, 3)} disabled={locked} onClick={() => setNeededBy(neededBy === addDays(today, 3) ? "" : addDays(today, 3))}>En 3 días</button>
              </div>
              <label className="field">
                Otra fecha
                <input className="input" type="date" value={neededBy} min={today} onChange={(e) => setNeededBy(e.target.value)} disabled={locked} />
              </label>
            </More>

            <More icon={<UserRound size={20} />} title="Lo trae otra persona" summary={byOther ? otherName.trim() || "Sí" : "No"} open={!!open.other} onToggle={toggle("other")}>
              <label className="consent">
                <input type="checkbox" checked={byOther} onChange={(e) => setByOther(e.target.checked)} disabled={locked} />
                Quien lo deja no es el dueño
              </label>
              {byOther && (
                <div className="grid2">
                  <label className="field">
                    Nombre
                    <input className="input" value={otherName} onChange={(e) => setOtherName(e.target.value)} maxLength={100} autoCapitalize="words" disabled={locked} />
                  </label>
                  <label className="field">
                    Celular
                    <input className="input" value={otherPhone} onChange={(e) => setOtherPhone(e.target.value)} type="tel" inputMode="tel" maxLength={20} disabled={locked} />
                  </label>
                </div>
              )}
            </More>
          </section>

          <div className="actionbar">
            <button className="btn" disabled={locked}>{busy ? "Registrando…" : "Registrar equipo"}</button>
          </div>
        </form>
      )}
    </>
  );
}
