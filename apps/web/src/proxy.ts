import { NextResponse, type NextRequest } from "next/server";

/**
 * Cabeceras de seguridad del portal (#7, R15).
 * - CSP con nonce por request: solo corren los scripts que Next marca con el nonce ('strict-dynamic').
 *   Un texto de cliente que logre colarse como <script> en la página no se ejecuta.
 * - Estilos: 'unsafe-inline' porque el portal usa atributos style={...}; un nonce no los cubre.
 *   El riesgo es menor (CSS no ejecuta código) y connect-src/img-src siguen limitando a dónde se envían datos.
 * - HSTS y upgrade-insecure-requests solo cuando el request llegó por HTTPS (no rompen el uso local por HTTP).
 */
export function buildCsp(nonce: string, opts: { dev: boolean; https: boolean }): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${opts.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(opts.https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/** HTTPS directo o detrás de un proxy/CDN que termina TLS. */
function isHttps(request: NextRequest): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return (forwarded ?? request.nextUrl.protocol.replace(":", "")) === "https";
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const https = isHttps(request);
  const csp = buildCsp(nonce, { dev: process.env.NODE_ENV === "development", https });

  // Next lee el nonce del CSP del request y lo pone en sus propios scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  // Un año, sin includeSubDomains ni preload hasta definir el dominio (#5) y saber qué otros subdominios hay.
  if (https) response.headers.set("Strict-Transport-Security", "max-age=31536000");
  return response;
}

export const config = {
  matcher: [
    {
      // Todo menos /api (lo responde la API, JSON), archivos estáticos de Next, íconos, marca y manifest.
      source: "/((?!api|_next/static|_next/image|icons|brand|manifest.webmanifest|sw.js|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
