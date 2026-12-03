"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { formText } from "@/lib/format";

const MIN_LENGTH = 12;

export default function CuentaPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);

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
        <p className="sub">Seguridad del acceso al portal</p>
      </header>

      <div className="stack">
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
          <h2>Sesiones</h2>
          <p className="muted" style={{ fontSize: "0.9rem" }}>
            Si perdiste el celular o entraste desde un equipo ajeno, cierra la sesión en todos los dispositivos, incluido este.
          </p>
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
