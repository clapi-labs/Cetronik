# ¿Hasta cuándo las fotos viven en Postgres? (#22)

**Decisión propuesta: se quedan en Postgres** (`Attachment.data`) mientras se cumpla cualquiera de estas dos condiciones, y se revisa antes de cruzarlas:

- las fotos ocupan **menos de 10 GB** en total, y
- la base completa pesa **menos de 20 GB** (límite práctico para que un respaldo diario y una restauración sigan siendo de minutos).

> Estos umbrales y las estimaciones de abajo son una propuesta con supuestos, **no mediciones de uso real** (todavía no hay clientes). La dueña o el dueño del negocio debe confirmarla; la sección «Cómo medirlo» da la consulta para reemplazar los supuestos por cifras reales a los 3 meses de uso.

## Por qué quedarse

- Un solo respaldo cubre datos y fotos, y la prueba de restauración (`docs/ops/BACKUPS.md`) las verifica juntas. Con almacenamiento aparte habría que respaldar y restaurar dos cosas y mantenerlas coherentes.
- Garantías que ya tiene el sistema y que se perderían o habría que rehacer: **sin URL pública** (cada foto pasa por la sesión del portal), **aislamiento por negocio** (se comprueba en cada consulta) y **borrado real al anonimizar** (la fila se borra con sus bytes y su miniatura).
- Es el volumen de un taller: unas pocas fotos por equipo.

## Estimación (supuestos)

| Supuesto | Valor |
|---|---|
| Equipos recibidos | 40 por semana (≈ 2 000 al año) |
| Fotos por equipo | 3 |
| Peso por foto guardada | ≈ 0,35 MB (el servidor la reduce a máx. 1 600 px; la del portal ya llega así) |
| Miniatura | ≈ 15 KB por foto |

**Medición del proceso de guardado** (2026-12-09, imágenes sintéticas de 12 MP / 4 000 × 3 000 pasadas por
`shrinkIfLarge` y `makeThumb`, las mismas funciones del servidor):

| Imagen | Llega | Se guarda |
|---|---|---|
| Poco detalle (fondo liso) | 370 KB | 9 KB |
| Detalle normal | 1,9 MB | 95 KB |
| Mucho detalle (placa, cables) | 5,7 MB | 269 KB |

Una foto real de celular reducida a 1 600 px suele quedar entre 150 y 450 KB, así que los 0,35 MB del supuesto son
conservadores. Cuando haya uso real, la consulta de «Cómo medirlo» reemplaza estas cifras.

≈ 120 fotos/semana × 0,35 MB ≈ **42 MB/semana ≈ 2,2 GB al año**. Se llega a 10 GB en unos **4–5 años**, y menos si el negocio crece o se suben fotos más grandes. Cada respaldo diario pesa lo que la base (comprimida, algo menos); con 7 diarios + 4 semanales, el espacio de respaldos ≈ 11 × el tamaño de la base.

## Lo que ya se hizo para que crezca despacio

- Las fotos mayores de 1 600 px se reducen al guardarlas (cámaras de 12 MP, fotos sin comprimir). Las pequeñas que traen metadatos (EXIF, ubicación) se vuelven a escribir sin ellos.
- La lista de Equipos usa miniaturas (`GET /photos/:id?size=thumb`), no la foto completa.
- Tope por foto de entrada: **5 MB** y **3 fotos por equipo** (antes 12; Daniel lo decidió el 2026-12-11). El peor caso baja de 60 MB a 15 MB por equipo. Los equipos que ya tenían más fotos las conservan; solo se rechazan las nuevas.
- Los archivos de los chats (fotos, videos, audios, documentos; hasta 16 MB cada uno) también viven en la base, en `MessageMedia`, y cuentan para los 10 GB: revisar su peso con la misma consulta de abajo cambiando `"Attachment"` por `"MessageMedia"`. Los videos son los que más pesan.
- Las fotos de un cliente, y los archivos de sus chats, se borran al anonimizarlo (24 meses).

## Cómo medirlo (a los 3 meses y luego cada 6)

```sql
-- Peso de las fotos y de la base, y crecimiento por mes (corre con cetronik_readonly)
SELECT pg_size_pretty(sum(octet_length(data) + coalesce(octet_length(thumb), 0))) AS fotos,
       count(*) AS cantidad,
       pg_size_pretty(pg_database_size(current_database())) AS base_completa
FROM "Attachment";

SELECT date_trunc('month', "createdAt") AS mes, count(*) AS fotos,
       pg_size_pretty(sum(octet_length(data))) AS peso
FROM "Attachment" GROUP BY 1 ORDER BY 1;
```

Anota la fecha y las cifras aquí. Si el crecimiento mensual real multiplicado por los meses que faltan para 10 GB da menos de 12 meses, se empieza el plan de abajo.

## Plan de migración (cuando se cruce un umbral)

Almacenamiento de objetos compatible con S3 (con cifrado en reposo), **sin pérdida de fotos y sin parar el servicio**:

1. **Expandir**: migración que agrega `Attachment.storageKey TEXT NULL` y hace `data` opcional (solo agrega; compatible con volver atrás).
2. **Escribir en los dos lados**: las fotos nuevas se guardan en el bucket y su `sha256`/tamaño en la fila; `data` queda `NULL`. La lectura usa `storageKey` si existe y `data` si no.
3. **Servir sin URL pública**: la API sigue siendo la puerta (`GET /photos/:id` comprueba sesión y negocio y entrega los bytes leídos del bucket), o URL firmadas de **≤ 60 segundos** generadas tras esa misma comprobación. El bucket es privado, sin listado público.
4. **Pasar las fotos viejas** con un script que, por cada fila con `data`: sube, **vuelve a descargar y compara el SHA-256**, y solo entonces pone `storageKey` y `data = NULL`. Es reanudable y se puede correr con el sistema en marcha.
5. **Borrado**: `deletePhoto` y la anonimización también borran el objeto (y las miniaturas), con una prueba que lo verifique. Los respaldos del bucket siguen la misma retención que los de la base (`docs/ops/BACKUPS.md`).
6. **Contraer**: cuando no queden filas con `data`, una migración posterior (con la etiqueta `migracion-destructiva-ok` del CI) quita la columna. Antes de eso, un respaldo completo.
