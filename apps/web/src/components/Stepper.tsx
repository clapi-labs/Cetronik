import { Check, Recycle, Undo2 } from "lucide-react";
import { dateOnly, dateTime, money, whoName } from "@/lib/format";
import type { OrderDetail, Status } from "@/lib/types";

/**
 * El paso a paso del equipo: Revisión → Cotización → Reparación → Listo → Entregado.
 * Si no se reparó, el paso de reparación queda saltado y el siguiente es «Para devolver».
 */
export type StepKey = "rev" | "quo" | "rep" | "rdy" | "end";

export interface Step {
  key: StepKey;
  label: string;
  state: "done" | "current" | "todo" | "skipped";
  tone?: "return" | "recycled";
}

const AT: Record<Status, number> = { RECEIVED: 0, QUOTE_SENT: 1, IN_REPAIR: 2, READY: 3, RETURN_READY: 3, DELIVERED: 4, RECYCLED: 4 };

export function stepsOf(status: Status, returned = false): Step[] {
  const isReturn = status === "RETURN_READY" || returned;
  const now = AT[status];
  const finished = status === "DELIVERED" || status === "RECYCLED";
  const base: { key: StepKey; label: string }[] = [
    { key: "rev", label: "Revisión" },
    { key: "quo", label: "Cotización" },
    { key: "rep", label: isReturn ? "Sin reparar" : "Reparación" },
    { key: "rdy", label: isReturn ? "Para devolver" : "Listo" },
    { key: "end", label: status === "RECYCLED" ? "Reciclado" : "Entregado" },
  ];
  return base.map((s, i) => {
    let state: Step["state"] = i < now || (finished && i === now) ? "done" : i === now ? "current" : "todo";
    if (isReturn && i === 2) state = "skipped";
    const tone = isReturn && (i === 2 || i === 3) ? "return" : status === "RECYCLED" && i === 4 ? "recycled" : undefined;
    return { ...s, state, tone };
  });
}

function Dot({ s }: { s: Step }) {
  return (
    <span className="sp-dot" aria-hidden>
      {s.state === "done" && (s.tone === "recycled" ? <Recycle size={11} /> : <Check size={11} strokeWidth={3} />)}
      {s.state === "skipped" && <Undo2 size={11} strokeWidth={3} />}
    </span>
  );
}

const cls = (s: Step) => `sp-${s.state}${s.tone ? ` sp-${s.tone}` : ""}`;
const stateText: Record<Step["state"], string> = { done: "hecho", current: "en curso", todo: "pendiente", skipped: "no aplica" };

/** Línea horizontal y compacta, para la tarjeta de la lista. */
export function StepperLine({ status }: { status: Status }) {
  return (
    <ol className="sp-line" aria-label="Paso a paso del equipo">
      {stepsOf(status).map((s) => (
        <li key={s.key} className={cls(s)} aria-current={s.state === "current" ? "step" : undefined}>
          <Dot s={s} />
          <span className="sp-label">{s.label}<span className="sr-only">: {stateText[s.state]}</span></span>
        </li>
      ))}
    </ol>
  );
}

/** Qué estados abren cada paso, para saber cuándo pasó y quién lo hizo. */
const STEP_STATUS: Record<StepKey, Status[]> = {
  rev: ["RECEIVED"],
  quo: ["QUOTE_SENT"],
  rep: ["IN_REPAIR"],
  rdy: ["READY", "RETURN_READY"],
  end: ["DELIVERED", "RECYCLED"],
};

/** El paso a paso vertical del detalle: cuándo pasó cada cosa, quién la hizo y, en el paso actual, qué falta. */
export function OrderSteps({ o }: { o: OrderDetail }) {
  const returned = o.status === "RETURN_READY" || o.events.some((e) => e.toStatus === "RETURN_READY");
  const lastTo = (st: Status[]) => [...o.events].reverse().find((e) => e.type === "STATUS_CHANGE" && e.toStatus && st.includes(e.toStatus));
  const quote = o.quotes.at(-1);
  const next = o.reminders.find((r) => r.state === "SCHEDULED");

  function detail(key: StepKey): string | null {
    if (key === "quo" && quote) return `${money(quote.total)}${quote.status === "APPROVED" ? " · aprobada" : quote.status === "REJECTED" ? " · rechazada" : ""}`;
    if (key === "rep" && returned) return o.returnReason ? `Motivo: ${o.returnReason}` : null;
    if (key === "rep" && o.finalPrice) return `Precio acordado ${money(o.finalPrice)}`;
    return null;
  }
  function waiting(key: StepKey): string | null {
    if (key === "rev") return "Revisándolo para cotizar.";
    if (key === "quo" && quote?.status === "APPROVED") return "Aprobó. Falta el pago.";
    if (key === "quo" && quote?.status === "REJECTED") return "No aceptó. Falta devolverlo.";
    if (key === "quo") return `Esperando que el cliente apruebe.${next ? ` Próximo recordatorio: ${dateOnly(next.dueAt)}.` : ""}`;
    if (key === "rep") return "En el taller, reparándose.";
    if (key === "rdy") return `Esperando que lo recojan.${next ? ` Próximo aviso: ${dateOnly(next.dueAt)}.` : ""}`;
    return null;
  }

  return (
    <ol className="sp-steps" aria-label="Paso a paso del equipo">
      {stepsOf(o.status, returned).map((s) => {
        const ev = s.key === "rev" ? undefined : lastTo(STEP_STATUS[s.key]);
        const at = s.key === "rev" ? o.receivedAt : ev?.at;
        const who = whoName(ev?.actor);
        const extra = detail(s.key);
        const shown = s.state === "done" || s.state === "current";
        const wait = s.state === "current" ? waiting(s.key) : null;
        return (
          <li key={s.key} className={cls(s)} aria-current={s.state === "current" ? "step" : undefined}>
            <Dot s={s} />
            <div className="sp-body">
              <div className="sp-row">
                <span className="sp-name">{s.label}<span className="sr-only">: {stateText[s.state]}</span></span>
                {at && shown && <span className="sp-when">{dateTime(at)}</span>}
              </div>
              {s.state !== "todo" && (extra || who) && <div className="sp-sub">{[extra, who && `por ${who}`].filter(Boolean).join(" · ")}</div>}
              {wait && <div className="sp-wait">{wait}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
