"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Camera, CalendarDays, ChevronDown, Images, PackageOpen, Search, UserRound, Wallet, X } from "lucide-react";
import { api } from "@/lib/api";
import { addDays, dayLabel, money, todayBogota } from "@/lib/format";
import { useCanEdit, useManualWhatsApp } from "@/lib/me";
import { useApi } from "@/lib/useApi";
import type { PriceItem } from "@/lib/types";
import { MAX_PHOTOS, preparePhoto } from "@/components/Photos";
import { MoneyInput } from "@/components/MoneyInput";
import { Clearable } from "@/components/Clearable";
import { WhatsAppIcon } from "@/components/WhatsApp";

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

/** Marca de «no es quien aparece»: con un espacio adelante no choca con ningún nombre. */
const OTHER_PERSON = " otra";

const OTHER_DEVICE = "Otros";
/** Si la lista de precios no carga (sin señal), los equipos de siempre. */
const FALLBACK_DEVICES = ["Ventilador", "Licuadora", "Olla arrocera", "Horno microondas", "Freidora de aire", OTHER_DEVICE];
/** Lo que se dice del arreglo elegido cuando no se sabe qué tiene. */
const REVIEW = "Por revisar";
/** Fallas comunes en estos aparatos: tocar una la agrega al texto. */
const FAULTS = ["No enciende", "Hace ruido", "No calienta", "No gira", "Se apaga solo", "Huele a quemado", "Otra"];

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
 * primero el celular (si ya es cliente no se pide el nombre); lo obligatorio es corto y se toca más de lo que se escribe (equipo y falla con atajos); lo opcional queda recogido
 * en filas y el botón de registrar siempre está a la mano, abajo. Al guardar, el cliente recibe el aviso con su código.
 * Las fotos se toman (o se eligen) aquí mismo y se suben justo después de crear el equipo.
 */
export default function NuevoEquipoPage() {
  const router = useRouter();
  const canEdit = useCanEdit();
  const manual = useManualWhatsApp();
  const today = useMemo(() => todayBogota(), []);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("+57");
  /** Nombres con los que ya está registrado un celular, y a quién se eligió si no es el único. */
  const [match, setMatch] = useState<{ phone: string; names: string[] } | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [device, setDevice] = useState("");
  const [otherDevice, setOtherDevice] = useState("");
  const [fault, setFault] = useState("");
  /** Arreglos elegidos de la lista de precios, o «hay que revisarlo» cuando no se sabe qué tiene. */
  const [chosen, setChosen] = useState<string[]>([]);
  const [review, setReview] = useState(false);
  /** Lo último que la lista puso en precio y abono: si la persona lo cambió a mano, la lista ya no lo pisa. */
  const autoPrice = useRef("");
  const autoDeposit = useRef("");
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

  const { data: priceList } = useApi<PriceItem[]>("/price-list");
  const devices = useMemo(() => {
    const fromList = [...new Set((priceList ?? []).map((p) => p.device))].filter((d) => d !== OTHER_DEVICE);
    return fromList.length ? [...fromList, OTHER_DEVICE] : FALLBACK_DEVICES;
  }, [priceList]);
  const services = (priceList ?? []).filter((p) => p.device === device);
  const work = services.filter((p) => chosen.includes(p.id));
  const listPrice = work.reduce((sum, p) => sum + p.price, 0);
  /** Abono que piden los arreglos elegidos (el microondas, la mitad). */
  const listDeposit = work.reduce((sum, p) => sum + (p.depositPct ? Math.round((p.price * p.depositPct) / 100) : 0), 0);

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
  /**
   * Al elegir arreglos se llenan precio y abono con la lista; lo que se escribió a mano no se pisa. `fresh`: cambió el
   * equipo o «hay que revisarlo», así que un precio escrito para lo anterior ya no vale (el abono recibido sí se queda).
   */
  function applyList(ids: string[], items: PriceItem[], fresh = false) {
    const sel = items.filter((p) => ids.includes(p.id));
    const total = sel.reduce((sum, p) => sum + p.price, 0);
    const dep = sel.reduce((sum, p) => sum + (p.depositPct ? Math.round((p.price * p.depositPct) / 100) : 0), 0);
    const nextPrice = total ? String(total) : "";
    const nextDeposit = dep ? String(dep) : "";
    if (fresh || price === "" || price === autoPrice.current) {
      setPrice(nextPrice);
      autoPrice.current = nextPrice;
    }
    if (deposit === "" || deposit === autoDeposit.current) {
      setDeposit(nextDeposit);
      autoDeposit.current = nextDeposit;
      if (dep) setOpen((p) => ({ ...p, deposit: true }));
    }
  }
  function chooseDevice(d: string) {
    const next = device === d ? "" : d;
    setDevice(next);
    setChosen([]);
    setReview(false);
    applyList([], [], true);
  }
  function toggleService(id: string) {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    setChosen(next);
    setReview(false);
    applyList(next, services);
  }
  function chooseReview() {
    setReview(!review);
    setChosen([]);
    applyList([], [], true);
  }
  /** Lo que queda escrito en el equipo: los arreglos elegidos (o «Por revisar») y lo que cuenta el cliente. */
  const faultToSend = [work.map((p) => p.service).join(" + "), review ? REVIEW : "", fault.trim()].filter(Boolean).join(". ").slice(0, 500);

  const addFault = (f: string) => setFault((cur) => (cur.includes(f) ? cur : cur.trim() ? `${cur.trim().replace(/[.,;]$/, "")}. ${f}` : f));

  /** Colombia va como se escribe; otro país se manda con su código, salvo que ya lo traiga con «+» o «00». */
  function phoneToSend(): string {
    const p = phone.trim();
    if (country === OTHER_COUNTRY || country === "+57" || /^(\+|00)/.test(p)) return p;
    return `${country}${p.replace(/\D/g, "").replace(/^0+/, "")}`;
  }

  // Con el número completo se busca si ya es cliente: así no se vuelve a pedir el nombre ni queda escrito de dos formas.
  const fullPhone = phoneToSend();
  const known = match?.phone === fullPhone ? match.names : [];
  const picked = who === OTHER_PERSON ? null : (who ?? (known.length === 1 ? known[0] : null));
  const customerName = known.length > 0 && who !== OTHER_PERSON ? picked : name.trim();
  useEffect(() => {
    setWho(null);
    const digits = fullPhone.replace(/\D/g, "");
    if (/^(\+|00)/.test(fullPhone) ? digits.length < 8 : digits.length < 10) return;
    let stale = false;
    const id = setTimeout(() => {
      // Si no se puede consultar (sin señal), simplemente se pide el nombre.
      api<{ names: string[] }>("/customers/lookup", { method: "POST", body: JSON.stringify({ phone: fullPhone }) })
        .then((r) => !stale && setMatch({ phone: fullPhone, names: r.names }))
        .catch(() => {});
    }, 250);
    return () => {
      stale = true;
      clearTimeout(id);
    };
  }, [fullPhone]);

  /** Lo que falta, dicho como lo diría una persona; abre la fila escondida si el problema está ahí. */
  function problem(): string | null {
    if (!phone.trim()) return "Escribe el celular del cliente.";
    if (country === OTHER_COUNTRY && !/^(\+|00)/.test(phone.trim())) return "Escribe el número con el código del país, por ejemplo +34 600 123 456.";
    if (!customerName) return known.length > 0 && who !== OTHER_PERSON ? "Toca de quién es el equipo." : "Escribe el nombre del cliente.";
    if (!deviceType) return device === OTHER_DEVICE ? "Escribe qué equipo es." : "Elige qué equipo es.";
    if (!faultToSend) return "Elige qué se le hace o cuenta qué falla tiene.";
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
          customerName,
          customerPhone: phoneToSend(),
          deviceType,
          brand: opt(brand),
          model: opt(model),
          fault: faultToSend,
          accessories: opt(accessories),
          ...(byOther ? { deliveredByName: opt(otherName), deliveredByPhone: opt(otherPhone) } : {}),
          ...(priceNum ? { price: priceNum, priceAccepted } : {}),
          ...(depositNum ? { depositAmount: depositNum, depositPaid } : {}),
          neededBy: opt(neededBy),
          ...(photos.length ? { photosComing: true } : {}),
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
                  <Clearable value={phone} onClear={() => setPhone("")} label="el celular" disabled={locked}>
                    <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" maxLength={22} autoComplete="off" enterKeyHint="next" aria-label={country === OTHER_COUNTRY ? "Número con código del país" : "Número de celular"} disabled={locked} />
                  </Clearable>
                </span>
                {country === OTHER_COUNTRY && <small className="muted">Empieza con el código del país, por ejemplo +34 600 123 456.</small>}
              </label>
              <div className="stack">
                {known.length > 0 && (
                  <div className="field known">
                    <span id="q-known">{known.length === 1 ? "Este número ya es de" : "Este número es de varias personas. ¿Quién es?"}</span>
                    <div className="pick" role="group" aria-labelledby="q-known">
                      {known.map((n) => (
                        <button type="button" key={n} aria-pressed={picked === n} disabled={locked} onClick={() => setWho(n)}>{n}</button>
                      ))}
                      <button type="button" aria-pressed={who === OTHER_PERSON} disabled={locked} onClick={() => setWho(OTHER_PERSON)}>Otra persona</button>
                    </div>
                  </div>
                )}
                {(known.length === 0 || who === OTHER_PERSON) && (
                  <label className="field">
                    Nombre
                    <Clearable value={name} onClear={() => setName("")} label="el nombre" disabled={locked}>
                      <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" autoCapitalize="words" enterKeyHint="next" aria-label="Nombre" disabled={locked} />
                    </Clearable>
                  </label>
                )}
              </div>
            </div>
          </section>

          <section className="card" aria-labelledby="q-device">
            <h2 className="q" id="q-device">¿Qué equipo es?</h2>
            <div className="stack">
              <div className="pick" role="group" aria-label="Tipo de equipo">
                {devices.map((d) => (
                  <button type="button" key={d} aria-pressed={device === d} disabled={locked} onClick={() => chooseDevice(d)}>{d}</button>
                ))}
              </div>
              {device === OTHER_DEVICE && (
                <label className="field">
                  ¿Cuál?
                  <Clearable value={otherDevice} onClear={() => setOtherDevice("")} label="el equipo" disabled={locked}>
                    <input className="input" value={otherDevice} onChange={(e) => setOtherDevice(e.target.value)} maxLength={60} autoFocus aria-label="¿Cuál?" disabled={locked} />
                  </Clearable>
                </label>
              )}
              {device && (
                <div className="field">
                  <span id="q-work" className="work-q">¿Qué se le hace?</span>
                  <div className="pick work" role="group" aria-labelledby="q-work">
                    {services.map((p) => (
                      <button type="button" key={p.id} aria-pressed={chosen.includes(p.id)} disabled={locked} onClick={() => toggleService(p.id)}>
                        {p.service}
                      </button>
                    ))}
                    <button type="button" className="review" aria-pressed={review} disabled={locked} onClick={chooseReview}>
                      <span><Search size={16} aria-hidden /> Hay que revisarlo</span>
                      <small>No se sabe qué tiene: el precio va después</small>
                    </button>
                  </div>
                </div>
              )}
              <label className="field">
                {chosen.length || review ? <span>¿Qué cuenta el cliente? <span className="muted">(opcional)</span></span> : "¿Qué falla tiene?"}
                <Clearable value={fault} onClear={() => setFault("")} label="lo escrito" disabled={locked} multiline>
                  <textarea className="input" value={fault} onChange={(e) => setFault(e.target.value)} maxLength={500} rows={2} aria-label={chosen.length || review ? "¿Qué cuenta el cliente?" : "¿Qué falla tiene?"} disabled={locked} />
                </Clearable>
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
                <MoneyInput value={price} onChange={setPrice} clearLabel="el precio" aria-label="¿Cuánto se le cobra al cliente?" disabled={locked} />
              </label>
              {listPrice > 0 && (
                <p className="list-hint">
                  Precio de la lista: <b className="num">{money(listPrice)}</b>. Si este caso es distinto, cámbialo.
                  {priceNum !== listPrice && (
                    <button type="button" className="linkish" disabled={locked} onClick={() => { setPrice(String(listPrice)); autoPrice.current = String(listPrice); }}>
                      Volver al de la lista
                    </button>
                  )}
                </p>
              )}
              {listDeposit > 0 && (
                <p className="list-hint">
                  Esta reparación pide abono de <b className="num">{money(listDeposit)}</b> antes de arreglarla: quedó en «Abono».
                </p>
              )}
              {!priceNum && <p className="muted" style={{ fontSize: "0.9rem" }}>{review ? "Se revisa primero: pones el precio cuando sepas qué tiene." : "¿Aún no sabes qué tiene? Déjalo vacío: pones el precio después de revisarlo."}</p>}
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
            <p className="muted" style={{ fontSize: "0.88rem", margin: "-4px 0 12px" }}>{manual ? "Quedan en el equipo. Desde el aviso puedes compartirlas con el cliente." : "Se le envían al cliente junto con el aviso."}</p>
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
                  <Clearable value={brand} onClear={() => setBrand("")} label="la marca" disabled={locked}>
                    <input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={60} aria-label="Marca" disabled={locked} />
                  </Clearable>
                </label>
                <label className="field">
                  Modelo
                  <Clearable value={model} onClear={() => setModel("")} label="el modelo" disabled={locked}>
                    <input className="input" value={model} onChange={(e) => setModel(e.target.value)} maxLength={60} aria-label="Modelo" disabled={locked} />
                  </Clearable>
                </label>
              </div>
              <label className="field">
                Accesorios que deja
                <Clearable value={accessories} onClear={() => setAccessories("")} label="los accesorios" disabled={locked}>
                  <input className="input" value={accessories} onChange={(e) => setAccessories(e.target.value)} maxLength={200} aria-label="Accesorios que deja" disabled={locked} />
                </Clearable>
              </label>
            </More>

            <More icon={<Wallet size={20} />} title="Abono" summary={depositNum ? `${money(depositNum)} · ${depositPaid ? "recibido" : "pendiente"}` : "Sin abono"} open={!!open.deposit} onToggle={toggle("deposit")}>
              <label className="field">
                ¿Cuánto dejó?
                <MoneyInput value={deposit} onChange={setDeposit} clearLabel="el abono" aria-label="¿Cuánto dejó?" disabled={locked} />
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
                    <Clearable value={otherName} onClear={() => setOtherName("")} label="el nombre de quien lo trae" disabled={locked}>
                      <input className="input" value={otherName} onChange={(e) => setOtherName(e.target.value)} maxLength={100} autoCapitalize="words" aria-label="Nombre" disabled={locked} />
                    </Clearable>
                  </label>
                  <label className="field">
                    Celular
                    <Clearable value={otherPhone} onClear={() => setOtherPhone("")} label="el celular de quien lo trae" disabled={locked}>
                      <input className="input" value={otherPhone} onChange={(e) => setOtherPhone(e.target.value)} type="tel" inputMode="tel" maxLength={20} aria-label="Celular" disabled={locked} />
                    </Clearable>
                  </label>
                </div>
              )}
            </More>
          </section>

          <div className="actionbar">
            <button className="btn wa" disabled={locked}><WhatsAppIcon size={20} /> {busy ? "Registrando…" : "Registrar y avisar al cliente"}</button>
          </div>
        </form>
      )}
    </>
  );
}
