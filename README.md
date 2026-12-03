# Cetronik

Gestión de reparaciones de electrodomésticos. Daniel registra los equipos desde Telegram, los clientes reciben avisos por WhatsApp y el dueño consulta todo en un portal pensado para celular. Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Correr en local

Requisitos: Node 22+ y Docker.

```bash
docker compose up -d db
npm install
cp apps/api/.env.example apps/api/.env   # y completar SESSION_SECRET
npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
CETRONIK_PASSWORD="una-clave-larga" DEMO_PASSWORD="otra-clave-larga" npm run seed -w @cetronik/api -- --demo   # --demo es opcional
npm run dev -w @cetronik/api    # API en http://127.0.0.1:4010
npm run dev -w @cetronik/web    # Portal en http://localhost:3000
```

El usuario del portal es `cetronik`. Con `--demo` se crea además un negocio de demostración aparte (usuario `demo`, con su propia contraseña `DEMO_PASSWORD`) para ver el portal con datos sin mezclarlos con los reales; no se puede crear en producción. Las contraseñas deben tener 12 caracteres o más y no contener el usuario ni «cetronik». Volver a correr el seed no cambia contraseñas existentes: para eso, `--reset-password` (usuario `cetronik`) o `--reset-demo` (usuario `demo`).

La contraseña se cambia desde el portal (menú del negocio → *Cuenta*), donde también se puede cerrar la sesión en todos los dispositivos. Tras 5 intentos fallidos el usuario queda bloqueado unos minutos.

Pruebas: `npm test` (necesita la base de datos levantada).

## Portal: Chats y marca

- **Chats** (`/conversaciones`): seguimiento de los mensajes de WhatsApp. Filtros *Todos / Piden ayuda / Atiendes tú*; desde un chat se puede **intervenir**, escribir y **devolver al sistema**. Mientras el proveedor de WhatsApp no esté conectado, los avisos quedan «En cola» y las respuestas del portal solo se registran.
- **Marca**: predominan el azul (#0049AF), el negro y el gris de Cetronik; CLAPI firma como **CLAPI SOLUTIONS** (logotipo en la cabecera, el riel y el login).
- Datos de demostración: `DEMO_PASSWORD=... npm run seed -- --demo --reset-demo` (usuario `demo`; solo toca el negocio demo).

## Pruebas

- `npm test` (API, ~450 pruebas contra la base local): reglas puras (códigos, celulares, horario, estados, recordatorios, urgencia, textos), flujos completos (ruta feliz, rechazo, sin reparación, sobrecosto, negociación, abonos, fines de semana, reciclaje, concurrencia), chats y HTTP (sesión, validaciones, aislamiento entre negocios).
- `python docs/e2e-check.py`: recorrido en el navegador, en celular y escritorio (login, búsqueda, urgencia, chats, gastos, contabilidad, cierre de sesión). Reinicia los datos demo.
- `python docs/responsive-check.py <carpeta>`: revisa 12 tamaños de pantalla (celulares, plegable, tablets) y guarda capturas.
