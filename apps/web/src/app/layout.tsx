import type { Metadata, Viewport } from "next";
import { Sora } from "next/font/google";
import { connection } from "next/server";
import { BRAND } from "@/lib/brand";
import "./globals.css";

// La tipografía de la guía de marca de CLAPI. next/font la descarga al compilar y la sirve desde el mismo dominio.
const sora = Sora({ subsets: ["latin"], display: "swap", variable: "--font-sora" });

export const metadata: Metadata = {
  title: `${BRAND.client.name} · ${BRAND.platform.name} ${BRAND.platform.product}`,
  description: `Gestión de reparaciones de ${BRAND.client.name} — tecnología ${BRAND.platform.name}`,
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: BRAND.client.name, statusBarStyle: "black-translucent" },
  robots: { index: false, follow: false }, // portal privado
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#001d4d",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Render por request: la CSP usa un nonce nuevo en cada página (src/proxy.ts) y una página estática no lo tendría.
  await connection();
  return (
    <html lang="es-CO" className={sora.variable}>
      <body>{children}</body>
    </html>
  );
}
