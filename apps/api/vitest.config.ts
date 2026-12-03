import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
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
