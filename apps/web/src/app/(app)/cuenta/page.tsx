"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import Link from "next/link";
import { dateTime, formText, ROLE_LABEL } from "@/lib/format";
import { isOwnerRole, useMe } from "@/lib/me";
import { useApi } from "@/lib/useApi";
import { ErrorBox } from "@/components/ui";
import { AppSetup } from "@/components/AppSetup";

interface DeviceSession {
  id: string;
  device: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

const MIN_LENGTH = 9;

export default function CuentaPage() {
  const router = useRouter();
  const me = useMe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const sessions = useApi<DeviceSession[]>("/auth/sessions");
  const [closing, setClosing] = useState<string | null>(null);
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);

  async function closeSession(s: DeviceSession) {
    setClosing(s.id);
    setSessionMsg(null);
    try {
      await api(`/auth/sessions/${s.id}`, { method: "DELETE" });
      if (s.current) return router.replace("/login");
      setSessionMsg(`Sesión cerrada en ${s.device}.`);
      await sessions.reload();
    } catch (err) {
      setSessionMsg(err instanceof Error ? err.message : "No se pudo cerrar la sesión");
    } finally {
      setClosing(null);
    }
  }

  async function changePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const next = formText(form, "next");
    setError(null);
    setDone(false);
    if (next !== form.get("repeat")) return setError("Las contraseñas nuevas no coinciden");
    if (next.length < MIN_LENGTH) return setError(`La contraseña debe tener al menos ${MIN_LENGTH} caracteres`);
    setBusy(true);
    try {
      await api("/auth/password", { method: "POST", body: JSON.stringify({ current: form.get("current"), next }) });
      formEl.reset();
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cambiar la contraseña");
    } finally {
      setBusy(false);
    }
  }

  async function logoutAll() {
    setBusy(true);
    await api("/auth/logout-all", { method: "POST" }).catch(() => null);
    router.replace("/login");
  }

  return (
    <>
      <header className="topbar">
        <h1>Cuenta</h1>
        <p className="sub">{me ? `${me.name} (${me.username}) · ${ROLE_LABEL[me.role]}` : "Seguridad del acceso al portal"}</p>
      </header>

      <div className="stack">
        {isOwnerRole(me?.role) && (
          <div className="card stack">
            <h2>Usuarios</h2>
            <p className="muted" style={{ fontSize: "0.9rem" }}>
              Da acceso a otras personas con su propio usuario: lo que hagan queda a su nombre.
            </p>
            <Link href="/cuenta/usuarios" className="btn ghost">Ver y agregar usuarios</Link>
          </div>
        )}
        <AppSetup />
        <form className="card stack" onSubmit={changePassword}>
          <h2>Cambiar contraseña</h2>
          {error && <div className="error" role="alert">{error}</div>}
          {done && <p role="status">Contraseña cambiada. Las sesiones abiertas en otros dispositivos se cerraron.</p>}
          <label className="field">
            Contraseña actual
            <input className="input" name="current" type="password" autoComplete="current-password" required />
          </label>
          <label className="field">
            Contraseña nueva
            <input className="input" name="next" type="password" autoComplete="new-password" minLength={MIN_LENGTH} maxLength={200} required />
          </label>
          <label className="field">
            Repite la contraseña nueva
            <input className="input" name="repeat" type="password" autoComplete="new-password" minLength={MIN_LENGTH} maxLength={200} required />
          </label>
          <p className="muted" style={{ fontSize: "0.85rem" }}>
            Mínimo {MIN_LENGTH} caracteres. Una frase de varias palabras es fácil de recordar y difícil de adivinar.
          </p>
          <button className="btn" disabled={busy}>{busy ? "Guardando…" : "Cambiar contraseña"}</button>
        </form>

        <div className="card stack">
          <h2>Dispositivos con la sesión abierta</h2>
          <p className="muted" style={{ fontSize: "0.9rem" }}>
            Si ves uno que no reconoces, ciérralo. Si perdiste el celular, cierra su sesión desde aquí o cierra todas.
          </p>
          {sessions.error && <ErrorBox message={sessions.error} onRetry={sessions.reload} />}
          {sessionMsg && <p role="status">{sessionMsg}</p>}
          {sessions.data && (
            <ul className="device-list" aria-label="Dispositivos">
              {sessions.data.map((d) => (
                <li key={d.id} className="expense">
                  <div className="what">
                    <b>
                      {d.device}
                      {d.current && <span className="stock" style={{ marginLeft: 8 }}>Este dispositivo</span>}
                    </b>
                    <span className="muted" style={{ fontSize: "0.85rem" }}>
                      Usado {dateTime(d.lastSeenAt)} · entró {dateTime(d.createdAt)}
                    </span>
                  </div>
                  <button className="btn small ghost" onClick={() => closeSession(d)} disabled={closing !== null} aria-label={`Cerrar la sesión de ${d.device}${d.current ? " (este dispositivo)" : ""}`}>
                    {closing === d.id ? "Cerrando…" : "Cerrar"}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {confirmAll ? (
            <div className="row" style={{ gap: 8 }}>
              <button className="btn danger" onClick={logoutAll} disabled={busy}>Sí, cerrar todas</button>
              <button className="btn ghost" onClick={() => setConfirmAll(false)} disabled={busy}>Cancelar</button>
            </div>
          ) : (
            <button className="btn ghost" onClick={() => setConfirmAll(true)}>Cerrar sesión en todos los dispositivos</button>
          )}
        </div>
      </div>
    </>
  );
}
