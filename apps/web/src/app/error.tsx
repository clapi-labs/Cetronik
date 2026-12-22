"use client";

/** Último recurso: si una pantalla falla al dibujarse, en vez de la página de error genérica se ofrece reintentar. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="card stack" role="alert" style={{ maxWidth: 420, margin: "20vh auto 0", textAlign: "center" }}>
      <h1>Algo salió mal</h1>
      <p className="muted">No se pudo mostrar esta pantalla. Tus datos están a salvo. Inténtalo de nuevo; si sigue igual, recarga la página.</p>
      <button className="btn" onClick={reset}>Reintentar</button>
    </main>
  );
}
