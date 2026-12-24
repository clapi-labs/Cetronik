/** @type {import('next').NextConfig} */
const API_URL = process.env.API_URL ?? "http://127.0.0.1:4010";

export default {
  poweredByHeader: false,
  // Solo en la imagen de Docker (NEXT_OUTPUT=standalone): un servidor mínimo con lo estrictamente necesario.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" } : {}),
  // El indicador flotante del modo desarrollo se queda sobre la pestaña "Equipos" en el celular y tapa los toques.
  devIndicators: false,
  // El navegador solo habla con este origen; así la cookie de sesión es del mismo sitio.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
  async headers() {
    return [
      // El navegador debe ver siempre la última versión del service worker.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          // Cámara y micrófono solo para este mismo origen: el Almacén escanea códigos de barras y en Chats se graban notas de voz.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};
