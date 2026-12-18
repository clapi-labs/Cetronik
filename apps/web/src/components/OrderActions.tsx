"use client";
import { useState, type FormEvent } from "react";
import { BadgeCheck, PackageCheck, Send, ThumbsDown, ThumbsUp, Undo2, Wrench } from "lucide-react";
import { api } from "@/lib/api";
import { formText, money } from "@/lib/format";
import { useCanEdit } from "@/lib/me";
import { MoneyInput } from "@/components/MoneyInput";
import type { OrderDetail } from "@/lib/types";

type Panel = "quote" | "prepaid" | "approve" | "reject" | "return" | "ready" | "deliver";

const digits = (v: string) => Number(v.replace(/\D/g, "")) || 0;
const NOTICE = "Se le avisa al cliente por WhatsApp.";

/** Lo que falta por cobrar al entregar: el precio acordado menos lo ya pagado (abono). */
export const balanceOf = (o: OrderDetail) => (o.finalPrice ? Math.max(0, o.finalPrice - o.payments.reduce((sum, p) => sum + p.amount, 0)) : 0);

/**
 * Todo el flujo del equipo desde el portal: cotizar, registrar lo que respondió el cliente, marcar listo, entregar o devolver
 * sin reparar. Muestra solo lo que tiene sentido en la etapa actual y pide confirmación antes de lo que le avisa al cliente.
 */
export function OrderActions({ o, onChanged }: { o: OrderDetail; onChanged: () => Promise<void> | void }) {
  const canEdit = useCanEdit();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [value, setValue] = useState("");

  if (!canEdit || o.status === "DELIVERED" || o.status === "RECYCLED") return null;

  const last = o.quotes.at(-1);
  const open = (p: Panel) => {
    setError(null);
    // Cotizar de nuevo parte de lo último que se cotizó.
    if (p === "quote" || p === "prepaid") setValue(last ? String(last.total) : "");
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
  const approve = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const pay = formText(new FormData(e.currentTarget), "payNow");
    return run("quote/answer", { kind: "APPROVE", ...(pay ? { payNow: pay === "now" } : {}) });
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
  const hint = {
    RECEIVED: "El equipo está en revisión. Cuando sepas cuánto cuesta, cotiza; si ya pagó la reparación, sáltate la cotización.",
    QUOTE_SENT: last ? `Cotización v${last.version} de ${money(last.total)} esperando la respuesta del cliente.` : "Esperando la respuesta del cliente.",
    IN_REPAIR: last ? "El cliente aprobó. Cuando termines, márcalo como listo." : "Reparación pagada por adelantado. Cuando termines, márcalo como listo.",
    READY: "Listo para que lo recojan.",
    RETURN_READY: "No se reparó. Listo para que lo recojan.",
  }[o.status];

  const Confirm = ({ text, label, onYes }: { text: string; label: string; onYes: () => void }) => (
    <div className="stack">
      <p>{text}</p>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn small" disabled={busy} onClick={onYes}>{busy ? "Guardando…" : label}</button>
        <button className="btn small ghost" disabled={busy} onClick={close}>Cancelar</button>
      </div>
    </div>
  );
  const Cancel = () => <button type="button" className="btn small ghost" disabled={busy} onClick={close}>Cancelar</button>;

  return (
    <section className="card next-step" aria-labelledby="actions-title">
      <h2 id="actions-title">Qué sigue</h2>
      <p className="muted" style={{ fontSize: "0.9rem", marginBottom: 10 }}>{hint}</p>
      {error && <div className="error" role="alert" style={{ marginBottom: 10 }}>{error}</div>}

      {!panel && (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {o.status === "RECEIVED" && <button className="btn" onClick={() => open("quote")}><Send size={16} aria-hidden /> Cotizar</button>}
          {(o.status === "RECEIVED" || o.status === "QUOTE_SENT") && <button className="btn ghost" onClick={() => open("prepaid")}><BadgeCheck size={16} aria-hidden /> Ya pagó la reparación</button>}
          {o.status === "QUOTE_SENT" && (
            <>
              <button className="btn" onClick={() => open("approve")}><ThumbsUp size={16} aria-hidden /> El cliente aprobó</button>
              <button className="btn ghost" onClick={() => open("reject")}><ThumbsDown size={16} aria-hidden /> El cliente rechazó</button>
            </>
          )}
          {o.status === "IN_REPAIR" && <button className="btn" onClick={() => open("ready")}><Wrench size={16} aria-hidden /> Marcar como listo</button>}
          {waiting && <button className="btn" onClick={() => open("deliver")}><PackageCheck size={16} aria-hidden /> Entregar al cliente</button>}
          {(o.status === "QUOTE_SENT" || o.status === "IN_REPAIR") && <button className="btn ghost" onClick={() => open("quote")}>Cambiar la cotización</button>}
          {!waiting && <button className="btn ghost" onClick={() => open("return")}><Undo2 size={16} aria-hidden /> Devolver sin reparar</button>}
        </div>
      )}

      {panel === "quote" && (
        <form className="stack" onSubmit={sendQuote}>
          {o.status === "IN_REPAIR" && <p className="muted" style={{ fontSize: "0.9rem" }}>Como ya estaba en reparación, el cliente tendrá que aprobar el nuevo valor.</p>}
          <label className="field">
            Valor de la reparación (COP)
            <MoneyInput value={value} onChange={setValue} required autoFocus />
          </label>
          <label className="field">
            Nota para el historial (opcional)
            <input className="input" name="notes" maxLength={300} />
          </label>
          {total > 0 && <p style={{ fontWeight: 650 }}>Se le cotiza al cliente: <span className="num">{money(total)}</span></p>}
          <p className="muted" style={{ fontSize: "0.88rem" }}>El cliente recibe este valor para que apruebe o rechace. {NOTICE}</p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small" disabled={busy || total <= 0}>{busy ? "Enviando…" : "Enviar cotización"}</button>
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

      {panel === "approve" && (
        <form className="stack" onSubmit={approve}>
          <p>Registra que el cliente aprobó {last ? `la cotización de ${money(last.total)}` : "la cotización"}. El equipo pasa a reparación (no se le avisa al cliente).</p>
          <label className="field">
            ¿Cuándo va a pagar?
            <select className="input" name="payNow" defaultValue="">
              <option value="">Aún no se sabe</option>
              <option value="now">Paga ahora</option>
              <option value="later">Paga al recoger el equipo</option>
            </select>
          </label>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small" disabled={busy}>{busy ? "Guardando…" : "Registrar aprobación"}</button>
            <Cancel />
          </div>
        </form>
      )}

      {panel === "reject" && (
        <form className="stack" onSubmit={reject}>
          <p>Registra que el cliente rechazó la cotización. El equipo queda listo para devolverlo sin reparar. {NOTICE}</p>
          <label className="field">
            Lo que dijo el cliente (opcional)
            <input className="input" name="reason" maxLength={300} />
          </label>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small" disabled={busy}>{busy ? "Guardando…" : "Registrar rechazo"}</button>
            <Cancel />
          </div>
        </form>
      )}

      {panel === "return" && (
        <form className="stack" onSubmit={giveBack}>
          <p>El equipo se devuelve sin repararlo y queda listo para que lo recojan. {NOTICE}</p>
          <label className="field">
            Motivo
            <input className="input" name="reason" required minLength={2} maxLength={300} autoFocus />
          </label>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small" disabled={busy}>{busy ? "Guardando…" : "Devolver sin reparar"}</button>
            <Cancel />
          </div>
        </form>
      )}

      {panel === "ready" && (
        <Confirm
          text={`El equipo queda listo para recoger. ${NOTICE}${balance ? ` Se le dice que el saldo por pagar es ${money(balance)}.` : ""} Empiezan los recordatorios de retiro.`}
          label="Sí, marcar como listo"
          onYes={() => run("status", { to: "READY" })}
        />
      )}

      {panel === "deliver" && (
        <Confirm
          text={`Se registra la entrega.${o.status === "READY" && balance ? ` Se cobra el saldo de ${money(balance)}.` : ""} Se le agradece al cliente por WhatsApp.`}
          label="Sí, entregar"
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
