import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

/**
 * Las pruebas abren muchas conexiones a la vez: 29 archivos en paralelo, cada uno con su PrismaClient, y ráfagas
 * de 8 a 30 transacciones simultáneas. Con 24 núcleos el pool de Prisma permite 49 conexiones por cliente, y en
 * una ráfaga algunas se rechazan en el acto («Can't reach database server», #27). Solo en las pruebas: un pool de
 * 8 por archivo hace que la ráfaga espere turno en vez de abrir 30 conexiones de golpe; la concurrencia que se
 * prueba sigue siendo real (8 transacciones a la vez contra Postgres). La URL de producción no se toca, y lo que
 * ya traiga la URL se respeta.
 */
function testDatabaseUrl(): string | undefined {
  const url = process.env.DATABASE_URL ?? (existsSync(".env") ? parseEnv(readFileSync(".env", "utf8")).DATABASE_URL : undefined);
  if (!url) return url;
  const extra = Object.entries({ connection_limit: "8", pool_timeout: "30", connect_timeout: "30" })
    .filter(([key]) => !new RegExp(`[?&]${key}=`).test(url))
    .map(([key, value]) => `${key}=${value}`);
  return extra.length ? `${url}${url.includes("?") ? "&" : "?"}${extra.join("&")}` : url;
}

const databaseUrl = testDatabaseUrl();

export default defineConfig({
  test: {
    env: databaseUrl ? { DATABASE_URL: databaseUrl } : {},
    // Solo las pruebas fuente. Desde vitest 4 ya no se excluye dist/ por defecto: tras `npm run build` (el CI compila antes
    // de la cobertura) corrían también las copias compiladas, el doble de pruebas a la vez y chocando entre sí.
    include: ["src/**/*.test.ts"],
    // Las pruebas hablan con Postgres y varios archivos corren a la vez (más aún con cobertura): 5 s por defecto es poco margen.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/index.ts", "src/seed.ts"],
      reporter: ["text-summary", "lcov"],
      // Piso de calidad: hoy está en ~98 %. Si un cambio baja de aquí, el CI lo rechaza.
      thresholds: { statements: 95, branches: 92, functions: 95, lines: 95 },
    },
  },
});
