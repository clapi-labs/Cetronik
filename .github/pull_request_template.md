## Qué cambia y por qué

<!-- Una o dos frases. -->

## Cómo se probó

- [ ] `npm test` (API)
- [ ] Probado en el portal (celular y escritorio si toca la interfaz)
- [ ] Si toca la base de datos: hay migración y se aplica desde cero

## Revisar con cuidado

<!-- Reglas de negocio, mensajes al cliente, dinero, horarios. -->

## Antes de unir

- [ ] Los 4 trabajos del CI en verde
- [ ] Si agrega una migración que borra datos: hay respaldo y el PR lleva la etiqueta `migracion-destructiva-ok`
- [ ] Sin claves ni contraseñas reales en el código
