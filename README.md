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

## Portal: Chats y marca

- **Chats** (`/conversaciones`): seguimiento de los mensajes de WhatsApp. Filtros *Todos / Piden ayuda / Atiendes tú*; desde un chat se puede **intervenir**, escribir y **devolver al sistema**. Mientras el proveedor de WhatsApp no esté conectado, los avisos quedan «En cola» y las respuestas del portal solo se registran.
- **Marca**: predominan el azul (#0049AF), el negro y el gris de Cetronik; CLAPI firma como **CLAPI SOLUTIONS** (logotipo en la cabecera, el riel y el login).
- Datos de demostración: `npm run seed -- --demo --reset-demo` (usuario `demo`; solo toca el negocio demo).

## Pruebas

- `npm test` (API, ~450 pruebas contra la base local): reglas puras (códigos, celulares, horario, estados, recordatorios, urgencia, textos), flujos completos (ruta feliz, rechazo, sin reparación, sobrecosto, negociación, abonos, fines de semana, reciclaje, concurrencia), chats y HTTP (sesión, validaciones, aislamiento entre negocios).
- `python docs/e2e-check.py`: recorrido en el navegador, en celular y escritorio (login, búsqueda, urgencia, chats, gastos, contabilidad, cierre de sesión). Reinicia los datos demo.
- `python docs/responsive-check.py <carpeta>`: revisa 12 tamaños de pantalla (celulares, plegable, tablets) y guarda capturas.

## Revisión automática (CI)

Todo pull request hacia `dev` o `main` (y cada push a esas ramas) corre `.github/workflows/ci.yml`:

| Chequeo | Qué verifica |
|---|---|
| API | migraciones desde cero en un Postgres limpio, tipos, compilación y las pruebas |
| Portal | tipos y `next build` |
| Recorrido en el navegador | `docs/e2e-check.py` en celular y escritorio contra API + portal reales |
| Política de commits | ningún commit, título o descripción con atribución a una IA |
| Secretos | no se cuelan claves, contraseñas ni archivos `.env` |
| Dependencias | `npm audit` de producción (solo avisa) |
| **CI completo** | un solo chequeo que resume los obligatorios: es el que se exige en la protección de la rama |

Para que bloquee de verdad: en GitHub, *Settings → Branches → Add rule* para `main` y `dev`, activar "Require status checks to pass" y elegir **CI completo**.
