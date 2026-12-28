"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BadgeCheck, ChevronDown, Clock, MessageSquare, PackageCheck, Pencil, Send, Undo2, Wrench, X } from "lucide-react";
import { api } from "@/lib/api";
import { formText, money, waLink } from "@/lib/format";
import { useCanEdit, useManualWhatsApp } from "@/lib/me";
import { MoneyInput } from "@/components/MoneyInput";
import { WhatsAppIcon } from "@/components/WhatsApp";
import type { OrderDetail } from "@/lib/types";

type Panel = "quote" | "prepaid" | "paid" | "later" | "reject" | "return" | "ready" | "deliver";

const digits = (v: string) => Number(v.replace(/\D/g, "")) || 0;
/** Va junto a cada botón verde: esa acción prepara un mensaje para el cliente. */
const NOTICE = {
  manual: "Al tocar el botón verde queda listo el mensaje: arriba aparece el botón para enviarlo desde tu WhatsApp.",
  api: "Al tocar el botón verde se le envía un mensaje al cliente por WhatsApp.",
};

/** Lo que falta por cobrar al entregar: el precio acordado menos lo ya pagado (abono). */
export const balanceOf = (o: OrderDetail) => (o.finalPrice ? Math.max(0, o.finalPrice - o.payments.reduce((sum, p) => sum + p.amount, 0)) : 0);

/**
 * Todo el flujo del equipo desde el portal: cotizar, registrar lo que respondió el cliente, marcar listo, entregar o devolver
 * sin reparar. Muestra solo lo que tiene sentido en la etapa actual y pide confirmación antes de lo que le avisa al cliente.
 */
export function OrderActions({ o, onChanged }: { o: OrderDetail; onChanged: () => Promise<void> | void }) {
  const canEdit = useCanEdit();
  const manual = useManualWhatsApp();
  const notice = NOTICE[manual ? "manual" : "api"];
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [more, setMore] = useState(false);

  if (!canEdit || o.status === "DELIVERED" || o.status === "RECYCLED") return null;

  const last = o.quotes.at(-1);
  const open = (p: Panel) => {
    setError(null);
    // Cotizar de nuevo parte de lo último que se cotizó.
    if (p === "quote" || p === "prepaid") setValue(last ? String(last.total) : "");
    setMore(false);
    setPanel(p);
  };
  const close = () => setPanel(null);

  async function run(path: string, body: unknown) {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${o.id}/${path}`, { method: "POST", body: JSON.stringify(body) });
      setPanel(null);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar la acción");
    } finally {
      setBusy(false);
    }
  }

  const total = digits(value);
  const sendQuote = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const notes = formText(new FormData(e.currentTarget), "notes").trim();
    return run("quote", { total, ...(notes ? { notes } : {}) });
  };
  const prepaid = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    return run("prepaid", { amount: total });
  };
  const reject = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const reason = formText(new FormData(e.currentTarget), "reason").trim();
    return run("quote/answer", { kind: "REJECT", ...(reason ? { reason } : {}) });
  };
  const giveBack = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    return run("status", { to: "RETURN_READY", reason: formText(new FormData(e.currentTarget), "reason").trim() });
  };

  const balance = balanceOf(o);
  const waiting = o.status === "READY" || o.status === "RETURN_READY";
  /** Lo que el cliente escribió por WhatsApp y aún no se resuelve. */
  const answer = last?.status === "APPROVED" || last?.status === "REJECTED" ? last.status : null;
  const hint = {
    RECEIVED: "Revisa el equipo. Cuando sepas cuánto cuesta arreglarlo, toca «Dar el precio».",
    QUOTE_SENT:
      answer === "APPROVED"
        ? `El cliente aprobó ${money(last!.total)}. Falta el pago: escríbele y, cuando quede claro, márcalo aquí.`
        : answer === "REJECTED"
          ? "El cliente no aceptó el precio. Escríbele y, cuando quede claro, devuelve el equipo."
          : `Esperando que el cliente responda${last ? ` al precio de ${money(last.total)}` : ""}. Si ya te respondió, márcalo aquí.`,
    IN_REPAIR: last ? "El cliente aceptó. Cuando termines el arreglo, toca «Ya está reparado»." : "La reparación ya está pagada. Cuando termines el arreglo, toca «Ya está reparado».",
    READY: "Está listo. Cuando el cliente venga por él, toca «Entregar al cliente».",
    RETURN_READY: "No se reparó. Cuando el cliente venga por él, toca «Entregar al cliente».",
  }[o.status];

  const Confirm = ({ text, label, onYes }: { text: string; label: string; onYes: () => void }) => (
    <div className="stack">
      <p>{text}</p>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn wa" disabled={busy} onClick={onYes}><WhatsAppIcon /> {busy ? "Guardando…" : label}</button>
        <button className="btn small ghost" disabled={busy} onClick={close}>Cancelar</button>
      </div>
    </div>
  );
  const Cancel = () => <button type="button" className="btn small ghost" disabled={busy} onClick={close}>Cancelar</button>;

  return (
    <section className="card next-step" aria-labelledby="actions-title">
      <h2 id="actions-title">Qué sigue</h2>
      {!panel && <p className="step-hint">{hint}</p>}
      {error && <div className="error" role="alert" style={{ marginBottom: 10 }}>{error}</div>}

      {!panel && (
        <>
          <div className={`step-main${o.status === "QUOTE_SENT" && answer !== "REJECTED" ? " two" : ""}`}>
            {o.status === "RECEIVED" && <button className="btn" onClick={() => open("quote")}><Send size={18} aria-hidden /> Dar el precio</button>}
            {o.status === "QUOTE_SENT" && answer !== "REJECTED" && (
              <>
                <button className="btn" onClick={() => open("paid")}><BadgeCheck size={18} aria-hidden /> Ya pagó</button>
                <button className="btn ghost" onClick={() => open("later")}><Clock size={18} aria-hidden /> Paga al recoger</button>
                {/* En modo manual nadie más anota el «no»: sin este botón el aviso diría que no se pudo reparar. */}
                <button className="btn ghost wide" onClick={() => open("reject")}><X size={18} aria-hidden /> No aceptó el precio</button>
              </>
            )}
            {answer === "REJECTED" && o.status === "QUOTE_SENT" && <button className="btn" onClick={() => open("reject")}><Undo2 size={18} aria-hidden /> Devolver sin reparar</button>}
            {o.status === "IN_REPAIR" && <button className="btn" onClick={() => open("ready")}><Wrench size={18} aria-hidden /> Ya está reparado</button>}
            {waiting && <button className="btn" onClick={() => open("deliver")}><PackageCheck size={18} aria-hidden /> Entregar al cliente</button>}
          </div>
          {answer && o.status === "QUOTE_SENT" && (
            manual ? (
              <a className="step-more" {...waLink(o.customer.phone)}><MessageSquare size={18} aria-hidden /> Escribirle por WhatsApp</a>
            ) : (
              <Link className="step-more" href={`/conversaciones?tel=${encodeURIComponent(o.customer.phone)}`}><MessageSquare size={18} aria-hidden /> Escribirle en el chat</Link>
            )
          )}
          {/* Lo menos frecuente queda recogido: a la vista solo está el paso normal. */}
          {!waiting && (
            <>
              <button className="step-more" aria-expanded={more} onClick={() => setMore((m) => !m)}>
                Otras opciones <ChevronDown size={18} aria-hidden style={{ transform: more ? "rotate(180deg)" : undefined }} />
              </button>
              {more && (
                <div className="step-main">
                  {o.status !== "RECEIVED" && <button className="btn ghost" onClick={() => open("quote")}><Pencil size={18} aria-hidden /> Cambiar el precio</button>}
                  {o.status === "RECEIVED" && <button className="btn ghost" onClick={() => open("prepaid")}><BadgeCheck size={18} aria-hidden /> Ya pagó la reparación</button>}
                  {answer !== "REJECTED" && <button className="btn ghost" onClick={() => open("return")}><Undo2 size={18} aria-hidden /> Devolver sin reparar</button>}
                </div>
              )}
            </>
          )}
        </>
      )}

      {panel === "quote" && (
        <form className="stack" onSubmit={sendQuote}>
          {o.status === "IN_REPAIR" && <p className="muted" style={{ fontSize: "0.9rem" }}>Como ya estaba en reparación, el cliente tiene que aceptar el nuevo precio.</p>}
          <label className="field">
            ¿Cuánto cuesta la reparación?
            <MoneyInput value={value} onChange={setValue} required autoFocus />
          </label>
          <label className="field">
            Nota para ustedes (opcional, el cliente no la ve)
            <input className="input" name="notes" maxLength={300} />
          </label>
          <p className="muted" style={{ fontSize: "0.88rem" }}>{notice}{manual ? "" : " Si responde «Aprobar» o «Rechazar», su chat se pinta de verde o rojo."}</p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn wa" disabled={busy || total <= 0}><WhatsAppIcon /> {busy ? "Guardando…" : "Guardar y avisar"}</button>
            <Cancel />
          </div>
        </form>
      )}

      {panel === "prepaid" && (
        <form className="stack" onSubmit={prepaid}>
          <p>
            La reparación ya está pagada: se salta la cotización y el equipo pasa directo a reparación. Se registra el pago y al entregar no queda saldo. No se le avisa al cliente.
          </p>
          <label className="field">
            Valor total de la reparación pagado (COP)
            <MoneyInput value={value} onChange={setValue} required autoFocus />
          </label>
          {o.depositAmount && o.depositPaid ? (
            <p className="muted" style={{ fontSize: "0.88rem" }}>El abono ya recibido ({money(o.depositAmount)}) cuenta dentro de este valor: solo se registra lo que falta.</p>
          ) : null}
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small" disabled={busy || total <= 0}>{busy ? "Guardando…" : "Registrar pago y pasar a reparación"}</button>
            <Cancel />
          </div>
        </form>
      )}

      {panel === "paid" && (
        <div className="stack">
          <p>El cliente ya pagó {last ? money(last.total) : "la reparación"}. Se registra el pago, al entregar no queda saldo y el equipo pasa a reparación.</p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small" disabled={busy} onClick={() => run("quote/answer", { kind: "APPROVE", paid: true })}>{busy ? "Guardando…" : "Sí, ya pagó"}</button>
            <Cancel />
          </div>
        </div>
      )}

      {panel === "later" && (
        <div className="stack">
          <p>El cliente aceptó y paga {last ? money(last.total) : "la reparación"} al recoger el equipo. El equipo pasa a reparación.</p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small" disabled={busy} onClick={() => run("quote/answer", { kind: "APPROVE", payNow: false })}>{busy ? "Guardando…" : "Sí, paga al recoger"}</button>
            <Cancel />
          </div>
        </div>
      )}

      {panel === "reject" && (
        <form className="stack" onSubmit={reject}>
          <p>El cliente no aceptó el precio. El equipo queda listo para devolverlo sin reparar. {notice}</p>
          <label className="field">
            Lo que dijo el cliente (opcional)
            <input className="input" name="reason" maxLength={300} />
          </label>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn wa" disabled={busy}><WhatsAppIcon /> {busy ? "Guardando…" : "Guardar y avisar"}</button>
            <Cancel />
          </div>
        </form>
      )}

      {panel === "return" && (
        <form className="stack" onSubmit={giveBack}>
          <p>El equipo se devuelve sin repararlo y queda listo para que lo recojan. {notice}</p>
          <label className="field">
            Motivo
            <input className="input" name="reason" required minLength={2} maxLength={300} autoFocus />
          </label>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn wa" disabled={busy}><WhatsAppIcon /> {busy ? "Guardando…" : "Devolver y avisar"}</button>
            <Cancel />
          </div>
        </form>
      )}

      {panel === "ready" && (
        <Confirm
          text={`El equipo queda listo para recoger. ${notice}${balance ? ` El saldo por pagar es ${money(balance)}.` : ""} Empiezan los recordatorios de retiro.`}
          label="Listo, avisar al cliente"
          onYes={() => run("status", { to: "READY" })}
        />
      )}

      {panel === "deliver" && (
        <Confirm
          text={`Se registra la entrega.${o.status === "READY" && balance ? ` Se cobra el saldo de ${money(balance)}.` : ""} ${notice}`}
          label="Entregar y avisar"
          onYes={() => run("status", { to: "DELIVERED" })}
        />
      )}
    </section>
  );
}

/** Registrar el abono, cambiar el monto o marcarlo recibido o pendiente. Solo mientras el equipo sigue en el local. */
export function DepositEditor({ o, onChanged }: { o: OrderDetail; onChanged: () => Promise<void> | void }) {
  const canEdit = useCanEdit();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!canEdit || o.status === "DELIVERED" || o.status === "RECYCLED") return null;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const amount = digits(formText(f, "amount"));
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${o.id}/deposit`, { method: "PATCH", body: JSON.stringify({ amount, paid: formText(f, "paid") === "yes" }) });
      setOpen(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el abono");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div style={{ marginTop: 12 }}>
        <button className="btn small ghost" onClick={() => setOpen(true)}>{o.depositAmount ? "Cambiar el abono" : "Registrar un abono"}</button>
      </div>
    );
  }
  return (
    <form className="stack" style={{ marginTop: 12 }} onSubmit={save}>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="grid2">
        <label className="field">
          Abono (COP)
          <input className="input" name="amount" inputMode="numeric" defaultValue={o.depositAmount ? String(o.depositAmount) : ""} required autoFocus />
        </label>
        <label className="field">
          Estado
          <select className="input" name="paid" defaultValue={o.depositAmount && !o.depositPaid ? "no" : "yes"}>
            <option value="yes">Recibido</option>
            <option value="no">Pendiente</option>
          </select>
        </label>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn small" disabled={busy}>{busy ? "Guardando…" : "Guardar abono"}</button>
        <button type="button" className="btn small ghost" disabled={busy} onClick={() => setOpen(false)}>Cancelar</button>
      </div>
    </form>
  );
}
