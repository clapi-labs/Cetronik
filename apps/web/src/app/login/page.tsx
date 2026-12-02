"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { Tape } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
      });
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión");
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div className="brand">
        <Tape code="C-01" big />
        <h1>Cetronik</h1>
        <p>Ingresa para ver los equipos, las cotizaciones y las cuentas del taller.</p>
      </div>
      <form className="stack" onSubmit={submit}>
        {error && <div className="error" role="alert">{error}</div>}
        <label className="field">
          Usuario
          <input className="input" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" required />
        </label>
        <label className="field">
          Contraseña
          <input className="input" name="password" type="password" autoComplete="current-password" required />
        </label>
        <button className="btn accent" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
      </form>
    </main>
  );
}
