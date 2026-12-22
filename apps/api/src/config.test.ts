import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const SECRET = "s".repeat(40);
const prod = (DATABASE_URL: string) => () => loadConfig({ NODE_ENV: "production", SESSION_SECRET: SECRET, DATABASE_URL });

describe("configuración", () => {
  it("por defecto la API escucha solo en local", () => {
    expect(loadConfig({ SESSION_SECRET: SECRET, DATABASE_URL: "postgresql://a:b@localhost/x" }).HOST).toBe("127.0.0.1");
  });
  it("en desarrollo acepta las credenciales de docker-compose", () => {
    expect(() => loadConfig({ SESSION_SECRET: SECRET, DATABASE_URL: "postgresql://cetronik:cetronik@localhost:5432/cetronik" })).not.toThrow();
  });
  it.each([
    ["la contraseña de desarrollo", "postgresql://cetronik:cetronik@localhost:5432/cetronik", /contraseña de la base/],
    ["una contraseña corta", "postgresql://app:corta@localhost:5432/cetronik", /contraseña de la base/],
    ["una base remota sin TLS", "postgresql://app:una-clave-muy-larga-123@db.interna:5432/cetronik", /sslmode/],
    ["una URL inválida", "no-es-url", /URL válida/],
  ])("en producción rechaza %s", (_n, url, msg) => expect(prod(url)).toThrow(msg));
  it("en producción acepta una base remota con TLS y clave fuerte", () => {
    expect(prod("postgresql://app:una-clave-muy-larga-123@db.interna:5432/cetronik?sslmode=verify-full")).not.toThrow();
  });
});
