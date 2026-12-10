# Almacén: inventario y venta de productos

Cetronik también vende productos de mostrador (cargadores, cables, controles, pilas…). El Almacén lleva esa línea de
negocio **aparte de las reparaciones**: su inventario, sus ventas y su ganancia no se mezclan con las órdenes, los pagos
ni los gastos del taller.

## Qué hace

| Pantalla | Para qué |
|---|---|
| **Vender** (`/almacen`) | El campo del lector queda listo (borde verde, «Listo para escanear»). El lector de códigos (USB o Bluetooth) escribe el código y manda Enter: el producto entra a la venta, o suma uno si ya estaba, y avisa cuántos quedarán; no deja pasar de lo que hay en bodega. Si lo escrito no es un código, se busca por nombre; si no existe, ofrece registrarlo con ese código. En el celular con Chrome (Android) también se puede escanear con la **cámara**. El precio se toca para darle descuento. Abajo queda fijo el total con **Cobrar**: se elige el medio de pago con un toque y aparece la venta registrada con cómo quedó el inventario (antes → después). |
| **Productos** (`/almacen/productos`) | Cuántos productos hay, cuántos por reponer y (solo el dueño) cuánto vale lo que hay en bodega a costo. Búsqueda, filtros *Activos / Por reponer / Desactivados* y **Registrar producto** a mano: código (se escanea de la caja; si no trae, se genera uno), nombre, precio, costo, cantidad que llegó y desde cuántas unidades avisar. Cada producto muestra una barra de stock y atajos a *Entrada* y *Etiqueta*. |
| **Detalle del producto** | Precio, costo, stock y **etiquetas con código de barras** para imprimir (3 por fila). **Entrada de mercancía** (suma stock y recalcula el costo), **ajuste** con motivo (conteo, daño, pérdida), edición de datos, desactivar, y la bitácora de movimientos. |
| **Ventas** (`/almacen/ventas`) | Historial por periodo, una línea por venta; al tocarla se ven los productos, quién vendió y la ganancia. Una venta equivocada se **anula** con su motivo: el stock vuelve y la venta deja de contar. Nada se borra. |
| **Cierre del mes** (`/almacen/cierre`) | Por periodo (por defecto el mes): **total de ventas**, **costo de lo vendido**, **ganancia** y margen; por producto y por medio de pago; valor del inventario de hoy. Se descarga en **Excel y PDF** para el contador. |

La pestaña *Almacén* lleva una burbuja con los productos por reponer (en su mínimo o agotados).

## Reglas

- **Descuento automático del inventario.** Al cobrar, la venta y el descuento del stock son una sola transacción: si de
  un producto no alcanza, no se vende nada y el error dice cuánto queda. El descuento es condicionado
  (`stock >= lo pedido`), así que dos ventas simultáneas del último artículo no lo venden dos veces. La base también lo
  impide (`CHECK stock >= 0`).
- **Ganancia con el costo del momento.** Cada renglón vendido guarda nombre, código, precio y costo **congelados**:
  cambiar el precio o el costo del producto después no altera ventas ni cierres pasados.
- **Costo promedio ponderado.** Una entrada de 10 unidades a $2.000 sobre 10 que costaban $1.000 deja el costo en
  $1.500, que es el que se usa en las ventas siguientes.
- **Consecutivo sin huecos.** Las ventas se numeran V-0001, V-0002… por negocio (un bloqueo de Postgres por negocio
  evita números repetidos).
- **El stock solo cambia con movimientos** (inicial, entrada, venta, anulación, ajuste), cada uno con el stock que dejó.
  No hay «editar stock» a mano.
- **Importes en pesos enteros, con IVA incluido.** Tope de $100.000.000 por unidad y $1.000.000.000 por venta (errores de dedo).
- **Sin datos de clientes.** Las ventas de mostrador no guardan nombre ni teléfono (Ley 1581: no se recoge lo que no
  hace falta). Solo una nota opcional.

## Separado de las reparaciones

| | Reparaciones | Almacén |
|---|---|---|
| Tablas | `Order`, `Payment`, `Expense`… | `Product`, `StockMovement`, `ProductSale`, `ProductSaleItem` |
| API | `/orders`, `/dashboard`, `/expenses` | `/store/*` |
| Portal | Equipos, Contabilidad, Gastos | Almacén |
| Exportes | `cetronik-contabilidad-….xlsx/pdf` | `cetronik-almacen-….xlsx/pdf` |

Una prueba (`store.test.ts`, «es una contabilidad aparte») comprueba que vender productos no mueve la Contabilidad de
reparaciones, ni al revés.

**Ojo al registrar compras de mercancía:** se registran como *entrada de mercancía* en el producto, **no** en Gastos.
Si se anotan en Gastos, el costo quedaría contado dos veces (en la utilidad del taller y en el costo de lo vendido).

## Códigos de barras

- Si el producto ya trae código (EAN-13, UPC-A, EAN-8 o cualquier Code 128), se registra con ese: se escanea de la caja.
  Un UPC-A de 12 dígitos se encuentra también si el lector lo manda como EAN-13 (con un 0 delante), y al revés.
- Si no trae, se genera un **EAN-13 interno** con prefijo `2` (rango que GS1 reserva para uso dentro de la tienda: nunca
  choca con un producto comercial) y dígito de control válido.
- La etiqueta la dibuja la API en SVG (`GET /store/products/:id/barcode.svg`): EAN-13/EAN-8 si el código lo es, Code 128
  para lo demás. **No se añadió ninguna librería**: el codificador (`apps/api/src/domain/barcode.ts`) es corto y tiene pruebas.
  Además se verificó con un lector real (zxing-cpp): EAN-13, UPC-A, EAN-8, Code 128 juego B y juego C, y códigos
  internos se leen bien.
- Para escanear basta un **lector USB o Bluetooth en modo teclado** (los más comunes y baratos): no necesita drivers ni
  configuración. La cámara usa la API `BarcodeDetector` del navegador (Chrome en Android); donde no existe, el botón de
  la cámara no aparece. Por eso el portal permite la cámara al propio origen (`Permissions-Policy: camera=(self)`).

## API

| Método y ruta | Qué hace |
|---|---|
| `GET /store/products?q=&low=1&all=1` | Lista (búsqueda por nombre, categoría o código; solo stock bajo; incluir desactivados) |
| `GET /store/products/by-code/:code` | El producto de un código escaneado, o 404 |
| `GET /store/low-stock` | Cuántos productos están por reponer (burbuja) |
| `POST /store/products` | Registrar (código opcional: si falta se genera) |
| `GET/PATCH /store/products/:id` | Ver y editar (no el stock) |
| `POST /store/products/:id/stock` | `{ kind: "PURCHASE", quantity, unitCost? }` o `{ kind: "ADJUSTMENT", quantity: ±n, note }` |
| `GET /store/products/:id/movements` | Bitácora del inventario |
| `GET /store/products/:id/barcode.svg` | Etiqueta (`?label=0` sin el nombre) |
| `GET /store/sales?from=&to=` · `GET /store/sales/:id` | Ventas del periodo · una venta |
| `POST /store/sales` | `{ items: [{ productId, quantity, unitPrice? }], paymentMethod?, note? }` |
| `POST /store/sales/:id/void` | `{ reason }`: anula y devuelve el stock |
| `GET /store/report?from=&to=` | Cierre del periodo |
| `GET /store/report/export?format=xlsx\|pdf&from=&to=` | Cierre para el contador |

Todas piden sesión y solo ven los datos del negocio de esa sesión (probado en `store.test.ts`).

## Migración

`apps/api/prisma/migrations/20261209000000_store`: crea las cuatro tablas, dos enums y las restricciones `CHECK`
(stock y montos no negativos, cantidades positivas). No toca ninguna tabla existente. En producción se aplica con
`prisma migrate deploy` como siempre; `docs/ops/db-roles.sql` ya da permisos sobre tablas nuevas a `cetronik_app`.

## Pendiente / decisiones

- **Quién vende.** Cada persona entra con su usuario (#30) y la venta queda a su nombre («vendió Daniel»), igual que
  las anulaciones y los movimientos del inventario. El **operador** vende y maneja el inventario (ve el costo de los
  productos), pero no ve el *Cierre del mes* (la ganancia): eso es del dueño.
- **IVA.** Los precios se registran con IVA incluido y el cierre no lo separa. Si el negocio es responsable de IVA y el
  contador lo pide desglosado, hay que añadir la tarifa por producto.
- **Proveedores y cuentas por pagar** no están: una entrada de mercancía registra cantidad y costo, no a quién se le compró
  (va en la nota).
