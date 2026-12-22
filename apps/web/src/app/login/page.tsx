"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import logotipo from "@/assets/logotipo-clapi.svg";
import { api } from "@/lib/api";
import { BRAND } from "@/lib/brand";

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
      setError(err instanceof Error ? err.message : "No se pudo conectar. Intenta de nuevo.");
      setBusy(false);
    }
  }

  return (
    <main className="login">
      {/* method="post": si se toca «Entrar» antes de que cargue la página, la clave no queda en la dirección. */}
      <form method="post" onSubmit={submit}>
        <h1 className="sr-only">Iniciar sesión</h1>
        <div className="client-mark">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={BRAND.client.logo} alt={`${BRAND.client.name} ${BRAND.client.tagline}`} />
        </div>
        <label className="field">
          Usuario
          <input className="input" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required autoFocus />
        </label>
        <label className="field">
          Contraseña
          <input className="input" name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
        <div className="by">
          <p>Tecnología de</p>
          <Image src={logotipo} alt={BRAND.platform.name} loading="eager" priority />
          <p>{BRAND.platform.product}</p>
        </div>
      </form>
    </main>
  );
}
