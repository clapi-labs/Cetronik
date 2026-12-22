"use client";
import Link from "next/link";
import { Fragment, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { dateTime, formText, ROLE_LABEL } from "@/lib/format";
import { useMe } from "@/lib/me";
import type { PortalUser, Role } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { ErrorBox, Spinner } from "@/components/ui";

const MIN_LENGTH = 12;
/** Tal cual se escribió (una contraseña no se recorta). */
const rawText = (f: FormData, key: string) => {
  const v = f.get(key);
  return typeof v === "string" ? v : "";
};
const ROLES: Role[] = ["OPERATOR", "VIEWER", "OWNER"];
const ROLE_HELP: Record<Role, string> = {
  OWNER: "Todo, incluidos la Contabilidad, los Gastos, el cierre del Almacén y los usuarios.",
  OPERATOR: "El día a día: equipos, chats, recordatorios y vender en el Almacén. No ve el dinero del negocio.",
  VIEWER: "Ve lo mismo que el operador, sin poder cambiar nada.",
};

/**
 * Usuarios del negocio (#30): solo el dueño. Cada persona entra con su usuario y lo que hace en el portal queda a
 * su nombre en el historial.
 */
export default function UsuariosPage() {
  const me = useMe();
  const { data, error, loading, reload } = useApi<PortalUser[]>("/users");
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMsg(null);
    try {
      await action();
      setMsg({ ok: true, text: done });
      await reload();
      return true;
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "No se pudo guardar" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const body = { name: formText(f, "name"), username: formText(f, "username").toLowerCase(), role: formText(f, "role"), password: rawText(f, "password") };
    const ok = await run(
      () => api("/users", { method: "POST", body: JSON.stringify(body) }),
      `Listo: ${body.name} ya puede entrar con el usuario «${body.username}». Dale la contraseña en persona; la puede cambiar en Cuenta.`,
    );
    if (ok) {
      form.reset();
      setAdding(false);
    }
  }

  async function resetPassword(e: FormEvent<HTMLFormElement>, u: PortalUser) {
    e.preventDefault();
    const password = rawText(new FormData(e.currentTarget), "password");
    const ok = await run(
      () => api(`/users/${u.id}/password`, { method: "POST", body: JSON.stringify({ password }) }),
      `Contraseña de ${u.name} cambiada. Sus sesiones abiertas se cerraron.`,
    );
    if (ok) setResetting(null);
  }

  const patch = (u: PortalUser, body: Partial<Pick<PortalUser, "role" | "active">>, done: string) =>
    run(() => api(`/users/${u.id}`, { method: "PATCH", body: JSON.stringify(body) }), done);

  return (
    <>
      <header className="topbar">
        <Link href="/cuenta" className="muted" style={{ fontSize: "0.9rem" }}>← Cuenta</Link>
        <h1>Usuarios</h1>
        <p className="sub">Quién entra al portal y qué puede hacer. Lo que cada uno hace queda a su nombre.</p>
      </header>

      <div className="stack">
        {msg && (
          <p className={msg.ok ? "notice" : "error"} role={msg.ok ? "status" : "alert"}>
            {msg.text}
          </p>
        )}

        {error && <ErrorBox message={error} onRetry={reload} />}
        {loading && !data && <Spinner />}

        {data && (
          <section className="card stack" aria-label="Personas con acceso">
            <ul className="user-list">
              {data.map((u) => {
                const self = u.username === me?.username;
                return (
                  <li key={u.id} className={`expense${u.active ? "" : " off"}`}>
                    <div className="what">
                      <b>
                        {u.name}
                        {self && " (tú)"}
                        {!u.active && <span className="stock out" style={{ marginLeft: 8 }}>Desactivado</span>}
                      </b>
                      <span className="muted" style={{ fontSize: "0.85rem" }}>
                        {u.username} · {ROLE_LABEL[u.role]} · {u.lastSeenAt ? `usó el portal ${dateTime(u.lastSeenAt)}` : "nunca ha entrado"}
                      </span>
                      {!self && (
                        <div className="user-actions">
                          <select
                              className="input role-pick"
                              aria-label={`Rol de ${u.name}`}
                              value={u.role}
                              disabled={busy}
                              onChange={(e) => void patch(u, { role: e.target.value as Role }, `${u.name} ahora es ${ROLE_LABEL[e.target.value as Role].toLowerCase()}.`)}
                            >
                              {ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {ROLE_LABEL[r]}
                                </option>
                              ))}
                            </select>
                          <button className="btn small ghost" disabled={busy} onClick={() => setResetting(resetting === u.id ? null : u.id)}>
                            Nueva contraseña
                          </button>
                          {u.active ? (
                            <button className="btn small ghost" disabled={busy} onClick={() => void patch(u, { active: false }, `${u.name} ya no puede entrar; se cerraron sus sesiones.`)}>
                              Desactivar
                            </button>
                          ) : (
                            <button className="btn small ghost" disabled={busy} onClick={() => void patch(u, { active: true }, `${u.name} puede volver a entrar.`)}>
                              Reactivar
                            </button>
                          )}
                        </div>
                      )}
                      {resetting === u.id && (
                        <form className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }} onSubmit={(e) => resetPassword(e, u)}>
                          <label className="field" style={{ flex: "1 1 220px" }}>
                            Contraseña nueva para {u.name}
                            <input className="input" name="password" type="text" autoComplete="off" minLength={MIN_LENGTH} maxLength={200} required />
                          </label>
                          <button className="btn small" disabled={busy}>Guardar</button>
                        </form>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {adding ? (
          <form className="card stack" onSubmit={add}>
            <h2>Agregar a una persona</h2>
            <label className="field">
              Nombre
              <input className="input" name="name" maxLength={60} required placeholder="Daniel" autoComplete="off" />
            </label>
            <label className="field">
              Usuario para entrar
              <input
                className="input"
                name="username"
                minLength={3}
                maxLength={32}
                pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,31}"
                title="De 3 a 32 letras, números, punto, guion o guion bajo, sin espacios"
                required
                placeholder="daniel"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <fieldset className="field">
              <legend>Qué puede hacer</legend>
              {ROLES.map((r, i) => (
                <label key={r} className="radio">
                  <input type="radio" name="role" value={r} defaultChecked={i === 0} />
                  <span>
                    <b>{ROLE_LABEL[r]}</b>
                    <span className="muted"> · {ROLE_HELP[r]}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <label className="field">
              Contraseña inicial
              <input className="input" name="password" type="text" autoComplete="off" minLength={MIN_LENGTH} maxLength={200} required />
            </label>
            <p className="muted" style={{ fontSize: "0.85rem" }}>
              Mínimo {MIN_LENGTH} caracteres. Dásela en persona (no por chat); la persona la puede cambiar en Cuenta.
            </p>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn" disabled={busy}>{busy ? "Guardando…" : "Agregar"}</button>
              <button type="button" className="btn ghost" onClick={() => setAdding(false)} disabled={busy}>
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <button className="btn" onClick={() => (setAdding(true), setMsg(null))}>
            + Agregar a una persona
          </button>
        )}

        <section className="card stack" aria-label="Roles">
          <h2>Qué puede hacer cada rol</h2>
          <dl className="facts">
            {(["OWNER", "OPERATOR", "VIEWER"] as const).map((r) => (
              <Fragment key={r}>
                <dt>{ROLE_LABEL[r]}</dt>
                <dd>{ROLE_HELP[r]}</dd>
              </Fragment>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
