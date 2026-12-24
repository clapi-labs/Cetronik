// Lint de todo el proyecto. Reglas pensadas para atrapar errores reales, no para discutir estilo.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import security from "eslint-plugin-security";
import nextPlugin from "@next/eslint-plugin-next";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "**/.next/**", "graphify-out/**", "**/next-env.d.ts", "docs/**", "apps/api/vitest.config.ts"] },
  js.configs.recommended,

  // ---- Todo el código TypeScript (con información de tipos) ----
  {
    files: ["apps/**/*.{ts,tsx}"],
    extends: [...tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // Una promesa sin esperar es un error silencioso (un guardado que "no pasó").
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-var": "error",
      "prefer-const": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
    },
  },

  // ---- API (Node): reglas de seguridad ----
  {
    files: ["apps/api/src/**/*.ts"],
    plugins: { security },
    languageOptions: { globals: globals.node },
    rules: {
      ...security.configs.recommended.rules,
      // Falsos positivos conocidos de estas dos reglas con objetos indexados por claves propias.
      "security/detect-object-injection": "off",
    },
  },
  // Las pruebas pueden ser más libres.
  {
    files: ["apps/**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "security/detect-non-literal-fs-filename": "off",
    },
  },
  // El service worker del portal corre en el navegador, fuera de la página.
  { files: ["apps/web/public/sw.js"], languageOptions: { globals: globals.serviceworker } },
  // Archivos de configuración (Node).
  { files: ["**/*.mjs"], languageOptions: { globals: globals.node } },
  // Scripts de arranque en consola: aquí sí se imprime.
  { files: ["apps/api/src/index.ts", "apps/api/src/seed.ts"], rules: { "no-console": "off" } },

  // ---- Portal (React / Next) ----
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    plugins: { "@next/next": nextPlugin, "react-hooks": reactHooks },
    settings: { next: { rootDir: "apps/web" } },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      ...nextPlugin.configs["core-web-vitals"].rules,
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      // Datos que vienen del servidor: se tipan en lib/types.ts, no se exige validar cada acceso.
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
    },
  },
);
