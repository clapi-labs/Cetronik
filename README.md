# Cetronik

Gestión de reparaciones de electrodomésticos. Daniel maneja todo el flujo de los equipos desde el portal (registrar, cotizar, pasar las etapas y entregar), los clientes reciben avisos por WhatsApp y el dueño consulta todo en un portal pensado para celular. Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Correr en local

Requisitos: Node 22.12+ (o 24) y Docker.

```bash
docker compose up -d db
npm install
cp apps/api/.env.example apps/api/.env   # y completar SESSION_SECRET
npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
CETRONIK_PASSWORD="una-clave-larga" DEMO_PASSWORD="otra-clave-larga" npm run seed -w @cetronik/api -- --demo   # --demo es opcional
npm run dev -w @cetronik/api    # API en http://127.0.0.1:4010
npm run dev -w @cetronik/web    # Portal en http://localhost:3000
```

El usuario del portal es `cetronik`. Con `--demo` se crea además un negocio de demostración aparte (usuario `demo`, con su propia contraseña `DEMO_PASSWORD`) para ver el portal con datos sin mezclarlos con los reales; no se puede crear en producción. Las contraseñas deben tener 9 caracteres o más y no contener el usuario ni «cetronik». Volver a correr el seed no cambia contraseñas existentes: para eso, `--reset-password` (usuario `cetronik`) o `--reset-demo` (usuario `demo`).

La contraseña se cambia desde el portal (menú del negocio → *Cuenta*), donde también se puede cerrar la sesión en todos los dispositivos. Tras 5 intentos fallidos el usuario queda bloqueado unos minutos.

Pruebas: `npm test` (necesita la base de datos levantada).

## Portal: Chats y marca

- **Chats** (`/conversaciones`): el WhatsApp del negocio. Texto, fotos, videos, documentos y notas de voz; responder a un mensaje, reaccionar, no leídos y búsqueda. Filtros *Todos / No leídos / Por responder*. Cuando un cliente escribe, el sistema no le contesta: lo atiende una persona, y sus recordatorios automáticos quedan en pausa hasta tocar **Reanudar**. Mientras el proveedor de WhatsApp no esté conectado, los avisos quedan «En cola» y las respuestas del portal solo se registran.
- **Marca**: predominan el azul (#0049AF), el negro y el gris de Cetronik; CLAPI firma como **CLAPI SOLUTIONS** (logotipo en la cabecera, el riel y el login).
- Datos de demostración: `DEMO_PASSWORD=... npm run seed -- --demo --reset-demo` (usuario `demo`; solo toca el negocio demo).

- **Recordatorios** (`/recordatorios`): se envían solos al chat del cliente en horario de atención (cotización sin respuesta, equipo sin retirar a los 30 y 60 días). La pantalla muestra lo que sale hoy y después, lo ya enviado y, aparte, lo que necesita a alguien: confirmar un reciclaje, un aviso retenido porque alguien atiende ese chat o uno que no se pudo enviar. Cada aviso se puede posponer o no enviar. La burbuja del menú cuenta solo lo que necesita a alguien.

- **Usuarios** (*Cuenta → Usuarios*, solo el dueño): cada persona entra con su usuario y lo que hace queda a su nombre. Todas las cuentas son de dueño, salvo la del desarrollador (rol `DEV`, se asigna en la base), que además ve Salud del sistema y Costos.
- **Lista de precios** (módulo **Precios** del menú principal, junto a Equipos y Chats): lo que se cobra por cada arreglo (empieza con la lista de Cetronik). Al registrar un equipo se tocan el equipo y el arreglo, y el precio se llena solo (se puede cambiar); «Hay que revisarlo» deja el precio para después. Solo el dueño cambia la lista, también subiendo o bajando un porcentaje cuando cambian los precios.
- **Almacén** (`/almacen`): venta de productos de mostrador, con sus propias cuentas (aparte de las reparaciones). Se vende escaneando el código de barras (lector USB/Bluetooth o la cámara del celular), el inventario se descuenta solo y el *Cierre del mes* da ventas, costo de lo vendido y ganancia, en pantalla, Excel y PDF. Ver [docs/ALMACEN.md](docs/ALMACEN.md).

## App instalable y notificaciones

El portal se instala como app desde el navegador (en iPhone: Safari → Compartir → «Agregar a inicio»). En **Cuenta** se activan las notificaciones de cada dispositivo; hay un botón para enviar una de prueba. Avisan cuando un cliente escribe, aprueba o rechaza una cotización, un mensaje no sale o alguien registra un equipo desde otro dispositivo. No cuestan nada (Web Push estándar) y las llaves se crean solas en la base. Si un dispositivo pasa 14 días sin abrir la app, su sesión vence y deja de recibirlas hasta que vuelva a entrar.

## Pruebas

- `npm test` (API, ~800 pruebas contra la base local): reglas puras (códigos, celulares, horario, estados, recordatorios, urgencia, textos), flujos completos (ruta feliz, rechazo, sin reparación, sobrecosto, negociación, abonos, fines de semana, reciclaje, concurrencia), chats y HTTP (sesión, validaciones, aislamiento entre negocios).
- Las pruebas corren en paralelo contra la misma base y cada archivo usa su propio negocio, con chats e ids basados en la hora: la base local se puede reutilizar sin borrarla. En Windows con Docker Desktop puede salir, muy de vez en cuando, «Can't reach database server»: el reenvío de puertos de Docker rechaza alguna conexión en las ráfagas (Postgres ni la registra y en el CI no pasa, ver #27). Volver a correr basta.
- `python docs/e2e-check.py`: recorrido en el navegador, en celular y escritorio (login, búsqueda, urgencia, registro con la lista de precios, chats, gastos, contabilidad, cierre de sesión). Reinicia los datos demo.
- `python docs/responsive-check.py <carpeta>`: revisa 12 tamaños de pantalla (celulares, plegable, tablets) y guarda capturas.

## Cómo se trabaja

1. Se trabaja y se prueba en `dev`, en localhost (`npm run lint`, `npm test`, `python docs/e2e-check.py`). Subir a `dev` no corre nada en GitHub ni toca el servidor.
2. Para publicar se abre un pull request de `dev` a `main`. Ahí corre el CI.
3. Al unirlo, con el CI en verde, `.github/workflows/cd.yml` despliega en el servidor. Guía: [docs/ops/CD.md](docs/ops/CD.md).

## Revisión automática (CI)

Los pull requests y pushes a `main` (y una corrida semanal) ejecutan `.github/workflows/ci.yml`, con cuatro trabajos:

| Trabajo | Qué verifica |
|---|---|
| Código | compilación y tipos de API y portal, lint sin advertencias, dependencias y licencias, secretos (gitleaks), Semgrep, actionlint, higiene y commits sin atribución a una IA |
| Pruebas de la API | migraciones desde cero y todas las pruebas, con cobertura mínima (95 % en líneas, sentencias y funciones, 92 % en ramas) |
| Base de datos | que `schema.prisma` y las migraciones coincidan, que una migración nueva no borre datos sin la etiqueta `migracion-destructiva-ok`, y que un respaldo se restaure completo |
| Navegador | `docs/e2e-check.py` (celular y escritorio) y `docs/responsive-check.py` (12 tamaños) contra API y portal reales |

Las acciones de GitHub están fijadas por hash y con permisos de solo lectura. Localmente: `npm run lint`, `npm test`, `npm run coverage -w @cetronik/api`.

**Cómo se verificó el propio CI:** cada puerta se probó con una entrada mala (promesa sin esperar, cobertura bajo el piso, licencia no permitida, atribución a una IA, `.only`, migración con `DROP COLUMN`) para comprobar que falla. Los scripts `docs/e2e-check.py` y `docs/responsive-check.py` terminan con código de error si algo falla; y aceptan `BASE_URL` para apuntar a otro puerto.

**Advisories conocidos y aceptados:** `deepmerge-ts` y `effect` (alta) llegan por el CLI de Prisma (`migrate`/`generate`, solo desarrollo y despliegue); no corren en el servidor. Se revisan en cada actualización de Prisma.
