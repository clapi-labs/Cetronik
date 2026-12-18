# Cetronik: protección de datos personales (Ley 1581 de 2012)

Entrega de la issue #10. **Es un borrador técnico y no reemplaza la revisión de un abogado.** Antes de usar estos textos con clientes, alguien con formación jurídica debe validarlos y completar los datos entre corchetes.

Normas de referencia: Ley 1581 de 2012 y su reglamentación (Decreto 1377 de 2013, compilado en el Decreto 1074 de 2015, Libro 2, Parte 2, Título 2, Capítulo 25). La autoridad es la Superintendencia de Industria y Comercio (SIC).

## 1. Qué datos se tratan y para qué

| Dato | De quién | Para qué | Dónde |
|---|---|---|---|
| Nombre completo y celular | Cliente (titular) | Identificar al dueño del equipo y avisarle por WhatsApp de cada etapa: recepción, cotización, equipo listo, recordatorios de retiro y reciclaje | Tabla `Customer` |
| Nombre y celular de quien entrega el equipo | Tercero, si no es el dueño | Saber quién trajo el equipo y quién puede responder la cotización | `Order.deliveredBy*` |
| Mensajes de WhatsApp | Cliente | Atender sus preguntas y respuestas a cotizaciones | `Message`, `Conversation` |
| Fotos del equipo al recibirlo | Cliente (pueden mostrar seriales, direcciones o personas) | Dejar constancia del estado en que llegó | `Attachment` (bytes en la base) |
| Montos, abonos y pagos | Cliente | Contabilidad del negocio | `Order`, `Payment` |
| Ventas del Almacén (productos, cantidades, precio, medio de pago) | Nadie en particular: no se guarda quién compra | Inventario y cierre de las ventas de productos | `ProductSale`, `ProductSaleItem` |
| Nombre y usuario de quienes usan el portal, y qué hizo cada uno (historial del equipo, ventas, inventario) | Personal de Cetronik | Dar a cada persona su acceso y saber quién hizo cada cambio | `User`, `OrderEvent.actorId`, `ProductSale.soldById`/`voidedById`, `StockMovement.actorId`. Una persona que se va se **desactiva**, no se borra: sus acciones siguen a su nombre |
| Sesiones del portal: resumen del dispositivo («Chrome en Android») y cuándo se usó | Usuario del portal (personal de Cetronik) | Ver los dispositivos con la sesión abierta y cerrar los que no se reconozcan | `UserSession` (sin IP ni user-agent completo; las cerradas o vencidas se borran a los 30 días) |

No se recogen cédula, dirección, correo ni datos sensibles. **Mantenerlo así** (minimización): si algún día se piden, hay que actualizar la autorización y la política.

**Encargados** (terceros que procesan datos por cuenta de Cetronik): Meta (WhatsApp Business), Telegram (solo los mensajes de Daniel, que incluyen nombres y celulares de clientes), el proveedor del servidor y la base de datos (#5) y CLAPI SOLUTIONS como desarrollador y operador. Meta y Telegram procesan los datos fuera de Colombia. Esto se informa en la política (§3) y debería quedar en los contratos o condiciones con cada uno.

## 2. Autorización del titular

La autorización debe ser **previa, expresa e informada** y **hay que poder probarla**. Se pide en el local, al recibir el equipo. *(Decisión del dueño, 2026-12-17: el portal ya **no** trae la casilla de autorización ni la exige al registrar; la autorización queda en manos del procedimiento del local —guion y cartel— y ya no se guarda una prueba por cliente. La API aún acepta `consent: true` si algún día se quiere volver a dejar constancia.)*

### 2.1 Guion verbal para Daniel (en el local)

> «Para avisarle por WhatsApp cómo va su equipo, vamos a guardar su nombre y su celular. Los usamos solo para eso y para nuestra contabilidad, y no se los pasamos a nadie más. Puede pedirnos en cualquier momento que los corrijamos o los borremos. La política completa está en [enlace o cartel]. ¿Nos autoriza?»

Si el cliente dice que sí, Daniel lo registra en el portal (*Equipos → Registrar equipo*). Si se envía `consent: true` (hoy el portal no lo hace), el sistema guarda la fecha, la versión del texto (`2026-12`) y el canal (`VERBAL_LOCAL`) en el cliente (`Customer.consentAt`, `consentVersion` y `consentChannel`): esa es la prueba.

Si dice que no, se recibe el equipo igual, pero sin avisos por WhatsApp. El cliente pregunta por el estado en el local o por teléfono. *(Pendiente de producto: el portal debe permitir registrar un cliente «sin avisos».)*

Si quien entrega no es el dueño, se le pide la autorización por sus propios datos. Los del dueño solo se registran si quien entrega confirma que el dueño está de acuerdo; si no, se registra solo a quien entrega.

### 2.2 Primer mensaje de WhatsApp (refuerzo y prueba escrita)

En la plantilla de recepción (#4), al final:

> «Guardamos su nombre y celular solo para avisarle sobre este equipo y para nuestra contabilidad. Puede consultar, corregir o pedir que borremos sus datos escribiendo a [correo] o a este WhatsApp. Política: [enlace].»

### 2.3 Cartel en el local (aviso de privacidad)

> **Aviso de privacidad.** [Razón social / nombre del responsable], NIT/C.C. [ ], [dirección], [teléfono], [correo], es responsable del tratamiento de los datos que usted nos entrega al dejar un equipo en reparación: nombre y celular, suyos o de quien lo trae. Los usamos para identificar su equipo, avisarle por WhatsApp de su reparación y llevar nuestra contabilidad. Usted puede conocer, actualizar, rectificar y suprimir sus datos, revocar su autorización y presentar quejas ante la Superintendencia de Industria y Comercio. Política de tratamiento: [enlace o «disponible en el mostrador»].

## 3. Política de tratamiento de datos (borrador)

**Responsable.** [Razón social o nombre del comerciante], NIT/C.C. [ ], domicilio en [ciudad], dirección [ ], teléfono [ ], correo [ ].

**Datos y finalidades.** Nombre completo y número de celular del cliente y, cuando aplica, de quien entrega el equipo; mensajes que intercambia con nosotros por WhatsApp; fotografías del equipo al recibirlo; y los valores de cotizaciones y pagos. Finalidades: (a) identificar el equipo y a su dueño; (b) enviar por WhatsApp los avisos del servicio (recepción, cotización, equipo listo, recordatorios de retiro y aviso de reciclaje); (c) atender preguntas y respuestas del cliente; (d) llevar la contabilidad del negocio. **No** se usan para publicidad ni se venden o ceden a terceros.

**Encargados y transmisión internacional.** Para prestar el servicio usamos WhatsApp Business (Meta Platforms), Telegram y un proveedor de servidores en la nube. Estos proveedores pueden procesar los datos fuera de Colombia, en países con niveles adecuados de protección o bajo sus condiciones contractuales.

**Derechos del titular** (art. 8, Ley 1581): conocer, actualizar y rectificar sus datos; pedir prueba de la autorización; ser informado del uso que se les da; presentar quejas ante la SIC después de haber acudido a nosotros; revocar la autorización o pedir la supresión cuando no exista un deber legal o contractual de conservarlos; y acceder gratis a sus datos.

**Cómo ejercerlos.** Escribiendo a [correo] o al WhatsApp del negocio, o en el local. Responde [nombre o cargo].
- *Consultas:* se responden en máximo **10 días hábiles**. Si no es posible, se le informa el motivo y se responde en máximo **5 días hábiles** más.
- *Reclamos* (corrección, supresión, revocatoria o incumplimiento): se responden en máximo **15 días hábiles**, prorrogables **8 días hábiles** informando el motivo. Si al reclamo le falta información, se le pide dentro de los 5 días siguientes; si en 2 meses no la envía, se entiende que desistió.

**Conservación.** Los datos personales se conservan mientras haya un equipo en el taller y hasta **24 meses** después de entregado o reciclado el último. Después se anonimizan: se borran nombre, celulares, mensajes y fotos, y se conservan solo los valores contables sin datos que identifiquen a la persona. Si otro cliente vigente usa el mismo celular (una familia), su chat no se borra: se eliminan solo los mensajes sobre los equipos de quien se anonimiza, y la consulta de datos tampoco entrega los mensajes de la otra persona.

**Vigencia.** Esta política rige desde [fecha]. Los cambios importantes se informan por WhatsApp o en el local antes de aplicarlos.

## 4. Procedimiento para atender solicitudes

| Paso | Qué hacer | Cómo en el sistema |
|---|---|---|
| 1. Recibir | Anotar la fecha, quién pide, qué pide y por qué canal. Verificar la identidad: que escriba desde el celular registrado o que se presente con el código de la orden y el celular | — (pendiente: registro de solicitudes; por ahora, una hoja aparte) |
| 2. Consulta | Entregar todo lo que se guarda del titular | `exportCustomerData(prisma, tenantId, customerId)` devuelve sus datos, equipos, cotizaciones, pagos, mensajes y la prueba de autorización |
| 3. Corrección | Corregir nombre o celular | Pendiente: edición desde el portal o el bot |
| 4. Supresión o revocatoria | Si tiene equipos en el taller, explicarle que se borra cuando los retire (o pactar que los avisos se den por otro medio). Si no, anonimizar | `anonymizeCustomer(prisma, tenantId, customerId)`: borra nombre, celulares, mensajes, notas y fotos, deja constancia en el historial y conserva los montos |
| 5. Responder | Dentro de los plazos del §3, por el mismo canal | — |
| 6. Archivar | Guardar la solicitud y la respuesta (sin copiar los datos borrados) | — |

## 5. Plazo de conservación (implementado)

- `RETENTION_MONTHS = 24` en `src/services/privacy.ts`.
- `customersDueForAnonymization()` lista los clientes sin equipos activos cuyo último equipo se cerró hace más de 24 meses.
- ⬜ Trabajo programado (pg-boss, fase 2) que la corra una vez al mes y anonimice a esos clientes.
- ⬜ Los backups (#9) deben vencer en un plazo razonable (30 diarios y 12 mensuales), para que lo borrado no viva para siempre en copias.

**Para el abogado:** la contabilidad se conserva 10 años (art. 60 del Código de Comercio). Con la anonimización se conservan montos y fechas, pero ya no se sabe a qué cliente corresponden. Si las facturas deben identificar al cliente, la factura electrónica vive en el sistema de facturación y no en Cetronik.

## 6. Otras obligaciones a revisar

| Tema | Comentario |
|---|---|
| Registro Nacional de Bases de Datos (RNBD, SIC) | Desde el Decreto 090 de 2018 solo obliga a sociedades y entidades sin ánimo de lucro con activos totales de más de 100.000 UVT, y a entidades públicas. Un taller pequeño probablemente **no** está obligado; confirmarlo con el abogado o el contador |
| Ley 2300 de 2023 («dejen de fregar») | Limita los horarios y la frecuencia de los contactos de **cobranza y publicidad**. Los avisos del servicio ya salen solo de lunes a viernes de 9:30 a. m. a 6:00 p. m. Si algún día se envían promociones, se necesita una autorización aparte y respetar esa ley |
| Seguridad de la información | Es un deber del responsable (art. 17, literal d). Está cubierto por #6–#9 (modelo de amenazas, login, webhooks, secretos y backups) |
| Incidentes | Si hay una fuga de datos, hay que reportarla a la SIC (art. 17, literal n). Definir quién lo hace y en qué plazo como parte del plan de respuesta |
| Fotos | Se guardan en la base (`Attachment.data`), sin URL pública; solo se sirven a una sesión del mismo negocio (`GET /photos/:id`) y se borran al anonimizar (R16) |

## 7. Pendientes

**Para el equipo y el abogado**
- [ ] Revisar y completar los textos de §2 y §3 (razón social, NIT, dirección, correo y responsable).
- [ ] Publicar la política (enlace corto o página) y poner el cartel en el local.
- [ ] Confirmar lo del RNBD y la conservación contable.
- [ ] Incluir el texto de §2.2 en la plantilla de recepción (#4).

**Para el portal (fase 1)**
- [ ] ~~Preguntar la autorización en el portal~~ — retirado por decisión del dueño (2026-12-17): `POST /orders` ya no la exige. Sin la casilla no queda prueba por cliente; conviene mantener el cartel y el guion del local. Agregarlo a la checklist de revisión de #11.
- [ ] Opción «sin avisos por WhatsApp» para quien no autoriza.
- [ ] Comandos o vistas para consultar, corregir y borrar los datos de un cliente.

**Para la fase 2 y la 5**
- [x] Anonimización por plazo: `runRetention()` corre al arrancar la API y cada 6 horas (`index.ts`); anonimiza a los clientes vencidos de todos los negocios y deja el registro en el log.
- [ ] Retención de los backups.
