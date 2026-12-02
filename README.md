# Cetronik

Gestión de reparaciones de electrodomésticos. Daniel registra los equipos desde Telegram, los clientes reciben avisos por WhatsApp y el dueño consulta todo en un portal pensado para celular. Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Correr en local

Requisitos: Node 22+ y Docker.

```bash
docker compose up -d db
npm install
cp apps/api/.env.example apps/api/.env   # y completar SESSION_SECRET
npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
CETRONIK_PASSWORD="una-clave-larga" npm run seed -w @cetronik/api -- --demo   # --demo es opcional
npm run dev -w @cetronik/api    # API en http://127.0.0.1:4010
npm run dev -w @cetronik/web    # Portal en http://localhost:3000
```

El usuario del portal es `cetronik`. Con `--demo` se crea además un negocio de demostración aparte (usuario `demo`, misma contraseña) para ver el portal con datos sin mezclarlos con los reales.

Pruebas: `npm test` (necesita la base de datos levantada).
