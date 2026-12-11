# Informe de auditoría (2026-12-10)

Revisión del código de la API y del portal, con una prueba por cada fallo corregido en la API
(`apps/api/src/regressions.test.ts`). Todo quedó en la rama `dev`.

## Revisa primero

1. **Cobro al devolver sin reparar (no se cambió).** Un equipo aprobado que se devuelve sin reparar conserva el precio, y
   al marcarlo entregado se cobra el saldo completo. `flows.test.ts` lo fija como decisión del negocio. La misma regla
   aplica cuando el cliente **rechaza una segunda cotización** durante la reparación: se cobra la primera, que ya había
   aprobado. Confirma que ese segundo caso también es lo que quieres.
2. **El bot ahora pregunta más.** «no está listo» o «no ha aprobado» ya no cambian nada, y «no ha pagado» deja el abono
   pendiente. Es una regla sobre el texto, no entiende cualquier frase: el «sí / no» de confirmación sigue siendo la
   protección principal.
3. **Celular compartido.** Al borrar los datos de un cliente cuyo celular usa otro cliente, los mensajes entrantes que no
   están ligados a ningún equipo se conservan, porque no se sabe de quién son.

## Corregido

| Gravedad | Fallo | Arreglo |
|---|---|---|
| Alta | Dos «entregar» o «abono recibido» a la vez registraban el pago varias veces y repetían el aviso; dos cotizaciones a la vez daban error interno | La fila del equipo se bloquea durante cada cambio |
| Alta | «abono 50 mil no ha pagado» quedaba como **recibido** (en frase y en plantilla) | La negación se lee antes que «pagado» |
| Alta | «no está listo», «no se ha entregado», «no ha aprobado» se entendían como listo, entregado o aprobado | No cambia nada y lo explica |
| Alta | Borrar los datos de un cliente borraba también el chat de quien compartía el celular, y la consulta de datos le entregaba los mensajes del otro | Solo se borra y se entrega lo de sus equipos |
| Media | Un recordatorio retenido o en cola salía aunque el equipo ya hubiera cambiado de etapa | Se descarta (`CANCELLED`) y el portal dice «No se envió» |
| Media | Al corregir el celular, un aviso retenido podía quedar retenido para siempre | Vuelve a la cola si nadie atiende el chat nuevo |
| Media | «Cambiar contraseña» permitía seguir probando la contraseña con el usuario ya bloqueado | Aplica el mismo bloqueo (429) |
| Media | Si el sistema fallaba tras el «sí», la acción se perdía | Queda pendiente y avisa |
| Media | El archivo del cierre del almacén se cortaba en 1.000 ventas | Trae todas; la lista del portal avisa del tope |
| Media | Chats: los errores al enviar no se veían en el celular y se borraban solos | Se muestran en el hilo |
| Media | Chats: «Cargar anteriores» se deshacía a los 5 segundos | Se conservan |
| Baja | Pie de foto: se borraba cualquier letra seguida de número («a 5 cm») | Solo se quita el código del equipo |
| Baja | Un chat anonimizado seguía en la bandeja | Ya no se lista |
| Baja | Borrar dos veces una foto daba error interno | El segundo responde «no encontrada» |
| Baja | Restablecer la contraseña no quitaba el bloqueo | Lo quita |
| Baja | La tabla de eventos de webhook crecía sin límite | Se borra lo de más de 30 días |
| Baja | El operador veía la ganancia de cada venta | La pantalla Ventas la muestra solo al dueño |
| Baja | Si fallaba la búsqueda al vender, decía que el producto no existía | Dice que no pudo buscar |
| Baja | Accesibilidad: el foco se salía de las hojas del Almacén; el menú de recordatorios no cerraba con Esc; un botón de 26 px | Corregido |

### Segunda tanda (lo que había quedado pendiente)

| Gravedad | Fallo | Arreglo |
|---|---|---|
| Alta | «20 mil de mano de obra, repuestos 50 mil» armaba una cotización de 50 + 50 mil, y «190000, repuestos 30000» descartaba los 190.000 | Cada monto va con su etiqueta vecina; si hay más de una lectura, pregunta |
| Media | Si la base guardaba pero no respondía, repetir el «sí» duplicaba el registro o la cotización | El pendiente se consume en la misma transacción que el cambio |
| Media | Una foto pequeña enviada como archivo conservaba la ubicación | Se vuelve a escribir sin metadatos (solo las fotos nuevas) |
| Baja | El paquete de graphify era más viejo que su skill (en el equipo, no en el repo) | Fijado en 0.9.75 |

## Verificación

| Prueba | Resultado |
|---|---|
| `npm run lint` (cero advertencias), typecheck de API y portal, build del portal | Sin errores |
| Pruebas de la API | 1067 / 1067, y 50 corridas completas seguidas sin fallos |
| Cobertura (sentencias / ramas / funciones / líneas) | 97,0 / 93,1 / 97,8 / 97,7 % |
| `docs/e2e-check.py` (celular y escritorio, incluye axe) | 122 / 122 |
| `docs/responsive-check.py` (12 tamaños, de 280 a 1180 px) | 0 problemas |
| Revisión aparte a 375, 768, 1280 y 1920 px (recordatorios, cuenta, chat, hojas) | Sin desbordes ni errores |
| `npm audit` de producción y licencias | 0 vulnerabilidades; licencias permitidas |

Las pruebas de navegador se corrieron contra una base temporal, sin Telegram, que se borró al terminar.

## Seguridad revisada

Sesiones y bloqueo por intentos, permisos por rol, CSRF, CSP y cabeceras, firma y deduplicación de webhooks, validación de
entrada, aislamiento por negocio, SQL parametrizado, fotos y datos personales. En el portal no hay HTML sin escapar.

## Pendiente

- `npm audit` completo reporta 4 vulnerabilidades altas en la CLI de Prisma (`deepmerge-ts`, `effect`). Se corrigen
  pasando a Prisma 7, que ya tiene su plan en el issue #31: cambia la conexión a la base y el TLS de producción, y hay que
  probarlo en un entorno de pruebas antes.
- `export.test.ts` falló una vez, en la llamada a la base y no al comparar cifras. No se capturó el mensaje y no se
  repitió en 50 corridas; probablemente sea el rechazo de conexiones de Docker descrito en el issue #27.
- Cuando se conecte WhatsApp, el envío debe tomar solo los mensajes `QUEUED`.
- No se revisaron a fondo los datos de demostración, los scripts de respaldo ni los flujos de CI.
