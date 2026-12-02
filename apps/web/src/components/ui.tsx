import type { Status } from "@/lib/types";
import { STATUS_LABEL } from "@/lib/format";

/** El código de orden, dibujado como la cinta de enmascarar que Daniel pega en el equipo. */
export function Tape({ code, big }: { code: string; big?: boolean }) {
  return <span className={`tape${big ? " big" : ""}`}>{code}</span>;
}

const BADGE: Record<Status, string> = {
  RECEIVED: "b-review",
  QUOTE_SENT: "b-quote",
  NEGOTIATING: "b-quote",
  IN_REPAIR: "b-repair",
  READY: "b-pickup",
  RETURN_READY: "b-return",
  DELIVERED: "b-closed",
  RECYCLED: "b-closed",
};

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`badge ${BADGE[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function Spinner({ label = "Cargando…" }: { label?: string }) {
  return <p className="empty" role="status">{label}</p>;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error" role="alert">
      {message}
      {onRetry && (
        <>
          {" "}
          <button className="btn small ghost" onClick={onRetry}>Reintentar</button>
        </>
      )}
    </div>
  );
}
