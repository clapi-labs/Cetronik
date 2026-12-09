# Imagen de la API de Cetronik. Se construye desde la RAÍZ del repositorio (es un monorepo con workspaces):
#   docker build -f apps/api/Dockerfile --target api     -t cetronik-api:TAG .
#   docker build -f apps/api/Dockerfile --target migrate -t cetronik-migrate:TAG .
# `migrate` solo aplica las migraciones (prisma migrate deploy) y termina; `api` es el servicio.
FROM node:22-slim AS base
WORKDIR /app
# Prisma necesita OpenSSL; ca-certificates para hablar con Telegram y Meta por HTTPS.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

# Compilación: todas las dependencias (incluidas las de desarrollo) para generar Prisma y compilar TypeScript.
FROM base AS build
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w @cetronik/api --include-workspace-root
COPY apps/api apps/api
RUN cd apps/api && npx prisma generate && npm run build

# Migraciones: se corre una vez por despliegue, antes de levantar la API nueva.
FROM build AS migrate
WORKDIR /app/apps/api
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

# Solo lo que corre en producción.
FROM base AS deps
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w @cetronik/api --omit=dev

FROM base AS api
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4010
COPY --from=deps /app/node_modules ./node_modules
# El cliente de Prisma generado en la compilación (la CLI no viaja a producción).
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY apps/api/package.json ./apps/api/
WORKDIR /app/apps/api
USER node
EXPOSE 4010
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4010)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
