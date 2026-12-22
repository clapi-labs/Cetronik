import Link from "next/link";

export default function NotFound() {
  return (
    <main className="card stack" style={{ maxWidth: 420, margin: "20vh auto 0", textAlign: "center" }}>
      <h1>Esta página no existe</h1>
      <p className="muted">Puede que el enlace esté mal escrito o que ya no exista.</p>
      <Link href="/" className="btn">Ir a Equipos</Link>
    </main>
  );
}
