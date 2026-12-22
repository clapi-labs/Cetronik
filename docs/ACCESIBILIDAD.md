# Accesibilidad (#26)

Meta: **WCAG 2.1 AA** en todas las pantallas, en celular y escritorio.

## Qué se revisa solo (en cada PR)

El recorrido del navegador (`docs/e2e-check.py`, job `e2e` del CI) pasa **axe-core** (el mismo motor de la auditoría manual) con las etiquetas `wcag2a`, `wcag2aa`, `wcag21a` y `wcag21aa`, y **falla si aparece una violación de nivel serio o crítico** (contraste, nombre accesible, etiquetas, encabezados, roles ARIA…). Lo hace en:

| Pantalla / estado | Paso |
|---|---|
| Login, y login con el error de «clave incorrecta» | `accesibilidad: el login` y paso del error |
| Equipos, detalle del equipo, Chats, Recordatorios, Contabilidad, Gastos | `accesibilidad: cada pantalla…` |
| Menú del negocio abierto, formulario de gastos con error, Recordatorios con «Posponer» abierto, visor de fotos abierto | `accesibilidad: estados interactivos…` |
| Detalle del equipo con su sección de Recordatorios | `equipo: la sección Recordatorios…` |
| Cuenta con los dispositivos; Usuarios con el formulario abierto y con un operador | pasos `Cuenta: …` y `Usuarios: …` |
| Almacén: venta en curso, productos con stock bajo, formulario de producto nuevo, detalle del producto, ventas con la anulación abierta y cierre del mes | pasos `Almacén: …` |

Cada violación sale en el mensaje del paso con la regla, el nivel, cuántos elementos y el primer selector. Se comprobó que el detector **sí** falla: un texto de bajo contraste y un botón sin nombre dan `color-contrast` (serio) y `button-name` (crítico).

Correrlo en tu equipo: `npm ci`, levantar la API y el portal (ver el encabezado de `docs/e2e-check.py`) y `python docs/e2e-check.py`.

> Nota: axe-core solo detecta una parte de los problemas de accesibilidad; el resto exige una persona. Por eso hay también la revisión manual de abajo.

## Qué NO se puede automatizar (se hace a mano)

Con un lector de pantalla real (NVDA en Windows con Chrome, o TalkBack/VoiceOver en el celular), al menos antes de cada cambio grande de diseño:

- [ ] **Login**: se anuncia cada campo con su etiqueta, y el error de clave incorrecta se lee solo al aparecer.
- [ ] **Lista de Equipos**: cada tarjeta se lee como un enlace con código, equipo, cliente y estado; los filtros dicen si están activos («pulsado»).
- [ ] **Detalle del equipo**: el orden de lectura coincide con el visual; el visor de fotos atrapa el foco, se cierra con Escape y devuelve el foco a la miniatura; los botones de confirmación («Sí, borrar») se anuncian.
- [ ] **Recordatorios** (pestaña y detalle del equipo): «Ya lo atendí», «Posponer» y «Descartar» se distinguen por su texto, y el resultado de cada acción se anuncia.
- [ ] **Almacén · Vender**: al escanear o agregar un producto se anuncia «Agregado: …»; cada renglón dice de qué producto son la cantidad y el precio; «Cobrar» anuncia la venta registrada.
- [ ] Todo se puede hacer **solo con teclado**, con el foco siempre visible.

Anota aquí la fecha, el lector usado y lo que se encontró.

## Reglas para el código nuevo

- **Contraste**: 4,5:1 para texto normal y 3:1 para texto grande y componentes de interfaz. Revisa **cada color nuevo antes de usarlo** (la regla `color-contrast` de axe lo comprueba en el CI, pero un color que solo aparece en un estado que el recorrido no abre no se vería).
- Todo botón o enlace de solo ícono lleva `aria-label`; todo campo, su `<label>`; las imágenes, `alt` con sentido; los avisos de error, `role="alert"`.
- Un estado interactivo nuevo (menú, diálogo, panel que se abre) **se agrega al paso «estados interactivos»** del recorrido para que axe lo revise.
