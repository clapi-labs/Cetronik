# Seguridad

Cetronik maneja datos personales de clientes (nombre, celular) e información de dinero.

## Cómo reportar un problema
No abras un issue público. Escribe directamente a Clapi Solutions con el detalle y los pasos para reproducirlo.

## Qué revisa el CI en cada pull request a `main`
- Lint con reglas de seguridad y análisis estático (Semgrep: OWASP, Node, React).
- Búsqueda de secretos en todo el historial (gitleaks).
- Vulnerabilidades y licencias de las dependencias de producción (`npm audit`, firmas de paquetes).
- Migraciones que borran datos exigen una etiqueta explícita.
- Las acciones de GitHub están fijadas por hash.

## Reglas del proyecto
- Ninguna clave, token ni contraseña real va en el repositorio: se usan variables de entorno (`apps/api/.env`, ignorado por git).
- `SESSION_SECRET` de producción: mínimo 32 caracteres aleatorios.
- Cada negocio solo ve sus propios datos (todas las consultas filtran por `tenantId`; hay pruebas de aislamiento).
