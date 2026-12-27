# Roadmap: despliegue profesional de UniTrack

Objetivo: llevar UniTrack a un entorno de despliegue profesional, seguro, automatizado y fácil de mantener, aprendiendo cada pieza en el camino. Cada fase se apoya en la anterior y deja algo funcionando.

Marca `[x]` al terminar cada punto y anota en **Bitácora** lo aprendido o decidido.

## Fase 0 — Endurecer el código ✅

- [x] **Variables de entorno**: configuración centralizada y validada en `backend/src/config/env.js`; `.env.example` en backend y frontend; `VITE_API_URL` en el frontend.
- [x] **CORS** configurable por entorno (`CORS_ORIGIN`).
- [x] **Validación de datos** con `zod` (middleware `validate` en las rutas).
- [x] **Contraseñas**: bcrypt costo 12 con re-hash al iniciar sesión, política 8–72 caracteres, `password_hash` nunca sale del modelo, login con mensaje y tiempo idénticos exista o no el correo.
- [x] **Headers de seguridad** con `helmet`.
- [x] **Rate limiting** con `express-rate-limit` (estricto en `/api/auth/*`). Pendiente para Fase 1+: contadores en Redis si hay más de una instancia.
- [x] **Manejo de errores** centralizado (sin stack traces en producción).
- [x] **Logs estructurados** con `pino` y id por request.
- [x] **Healthcheck** `GET /api/health` que revise la BD (y `GET /api/health/live` sin BD).

## Fase 1 — Docker en local ✅

- [x] `Dockerfile` multi-stage del backend (alpine, usuario no-root, solo deps de producción) + apagado ordenado con SIGTERM.
- [x] `Dockerfile` del frontend (build de Vite servido por nginx no-root, con proxy `/api`, CSP y caché).
- [x] `docker-compose.yml` con backend, frontend y MySQL con volumen persistente.
- [x] Runner de migraciones (`npm run migrate`, servicio `migrate` en compose).
- [x] Docker Security: `.dockerignore`, sin secrets en la imagen, versiones fijas, MySQL sin puerto público, `read_only` donde aplique (+ `cap_drop: ALL`, `no-new-privileges`, redes separadas).

## Fase 2 — CI con GitHub Actions ✅

- [x] Pipeline en cada push/PR: lint, build, pruebas, `docker build` (`.github/workflows/ci.yml`).
- [x] Pruebas del backend (Vitest + Supertest contra una MySQL desechable, `docker-compose.test.yml`).
- [x] Seguridad: `npm audit`, Trivy sobre imágenes (`.github/workflows/security.yml`), Dependabot (`.github/dependabot.yml`).
- [x] Protección de rama `main` (no se mergea si la CI falla): ruleset "Proteger main" en Settings → Rules.

## Fase 3 — Servidor real (VPS)

- [ ] VPS y dominio (o subdominio gratuito).
- [ ] SSH solo con llaves, sin login de root.
- [ ] Firewall `ufw` (22, 80, 443) + `fail2ban`.
- [ ] HTTPS con Caddy como reverse proxy (Let's Encrypt automático).

## Fase 4 — CD (despliegue automático)

- [ ] Imágenes publicadas en GHCR, etiquetadas por SHA del commit.
- [ ] Despliegue por SSH (`docker compose pull && up -d`) + migraciones.
- [ ] Secrets en GitHub Environments y `.env` del servidor con permisos `600`.
- [ ] Entornos staging y producción (producción con aprobación manual).
- [ ] Procedimiento de rollback documentado.

## Fase 5 — Base de datos y persistencia

- [ ] Backups automáticos (`mysqldump` + cron) a almacenamiento externo.
- [ ] Restauración probada.
- [ ] Usuario de MySQL con permisos mínimos para la app.

## Fase 6 — Autenticación y autorización

- [ ] Login con Google (ID token verificado en backend → JWT propio).
- [ ] JWT en cookie `httpOnly` + `Secure` + `SameSite`, con refresh tokens.
- [ ] Auditoría de autorización: cada endpoint valida el dueño (`user_id`). Ya corregido: `POST /api/schedule/grid` aceptaba materias de otros usuarios y `POST /api/semesters/:semesterId/subjects`, semestres de otros usuarios.

## Fase 7 — Monitoreo, logs y errores

- [ ] Sentry en frontend y backend.
- [ ] Uptime Kuma vigilando `/api/health`.
- [ ] (Opcional) Grafana + Loki para logs y métricas.

## Bitácora

- **2026-11-26** — Se crea el roadmap. Arranca la Fase 0 con variables de entorno y CORS.
- **2026-11-26** — Hecho: `config/env.js` centraliza y valida la configuración (si falta un secret, el backend no arranca); CORS lee `CORS_ORIGIN`; el frontend usa `VITE_API_URL`; `.env.example` en ambos paquetes y `.env*` ignorados en git. Verificado: un origen no permitido no recibe `Access-Control-Allow-Origin`.
- **2026-11-26** — Hecho: validación con zod. Middleware `validate` + esquemas en `validators/`; los controladores ya no validan a mano. Contraseña de 8–72 caracteres (72 es el límite real de bcrypt). Registro muestra el error del servidor. De paso: el horario aceptaba materias ajenas (autorización) y `dotenv` dependía de la carpeta actual. Verificado con 28 peticiones contra el backend local.
- **2026-11-27** — Hecho: `helmet` y rate limiting (API 500/15 min; login 10 fallidos/15 min; registro 10/hora) con `TRUST_PROXY` configurable. Login y Registro muestran el mensaje del servidor (incluido el 429). Quitado un `console.log` que imprimía el token en la consola del navegador. Verificado: headers presentes, `X-Powered-By` ausente y el intento 11 de login responde 429 con CORS.
- **2026-11-27** — Hecho: manejo de errores centralizado. `error.middleware.js` (404 JSON, JSON malformado 400, 413, `ER_DUP_ENTRY` 409, 500 genérico) y se quitaron los 30 `try/catch` de los controladores, aprovechando que Express 5 reenvía los errores async. Antes, un JSON malformado recibía la página HTML por defecto de Express (con stack trace fuera de producción), y el horario devolvía `error.message` de MySQL al cliente. `server.js` termina el proceso ante errores fatales. Verificado con la BD caída en modo desarrollo y producción, y con la regresión de validación (28/28).
- **2026-11-27** — Hecho: logs estructurados con pino + pino-http. Una línea JSON por petición (id, userId, status, tiempo) y nivel según el resultado; los 500 incluyen el stack en el log y `requestId` en la respuesta. Header `X-Request-Id` (reutiliza el del proxy si es válido). Sin bodies ni tokens en los logs (verificado: la contraseña enviada no aparece). `LOG_LEVEL` configurable. En Fase 7 estos JSON son los que leerá Loki.
- **2026-11-27** — Hecho: healthchecks `live` (sin BD) y `ready` (`SELECT 1` con timeout de 2 s → 503), fuera del rate limit y sin ensuciar los logs. Verificado con la BD arriba, inexistente y sin responder (503 a los 2 s), 520 consultas seguidas sin 429 y regresión 28/28. De la Fase 0 solo queda el punto de **Contraseñas**.
- **2026-11-27** — Hecho: contraseñas. `/api/users/me` devolvía `password_hash` (`SELECT *`); ahora el modelo solo expone columnas públicas. Login con mensaje genérico y `bcrypt.compare` contra un hash de relleno cuando el correo no existe (medido: 386 vs 387 ms). Costo de bcrypt 10 → 12, y las cuentas antiguas se re-hashean solas al iniciar sesión. El registro devuelve token (antes `Register.tsx` iniciaba sesión con `undefined`). Verificado 9/9 + regresión 28/28. **Fase 0 cerrada.**
- **2026-12-01** — Docker Desktop instalado (WSL 2, límite de 6 GB en `.wslconfig`). Hecho: `backend/Dockerfile` multi-stage sobre `node:22.23.5-alpine3.24` (versión fija), `npm ci --omit=dev`, sin npm en la imagen final, código de root y proceso como `node` (no puede modificar su propio código), `HEALTHCHECK` contra `/api/health/live`, y `.dockerignore` que deja fuera `.env` y `node_modules`. `server.js` maneja SIGTERM (cierra el servidor y el pool). Verificado: sin `.env` ni devDependencies dentro, estado `healthy`, conexión a MySQL del host por `host.docker.internal`, `docker stop` en 788 ms con salida 0. El arranque en producción rechazó el `JWT_SECRET` corto de desarrollo, como se diseñó en la Fase 0.
- **2026-12-01** — Hecho: `frontend/Dockerfile` (compila con Node y sirve con `nginx-unprivileged:1.31.7-alpine3.24`, usuario `nginx`, puerto 8080; imagen de 92 MB sin Node). `nginx/default.conf`: fallback de la SPA a `index.html`, `/assets/` con caché de un año (nombres con hash) e `index.html` sin caché, gzip, `/healthz`, y proxy de `/api/` al contenedor `backend` (resuelto en cada petición con el DNS de Docker) con `X-Forwarded-*` y `X-Request-Id`. El frontend se compila con `VITE_API_URL=/api`: mismo origen, sin CORS. CSP estricta (solo Google Fonts como externo) sin violaciones en Login, Registro, Inicio, Horario y To-Do. Verificado con los dos contenedores en una red de Docker: registro e inicio de sesión de punta a punta, recarga en rutas internas, backend sin puerto publicado y el mismo request id en el log de nginx y en el de pino.
- **2026-12-01** — Hecho: `docker-compose.yml` con `db` (MySQL 8.0.45, volumen `db-data`, sin puertos), `migrate`, `backend` y `frontend` (solo `127.0.0.1:8080`). Esquema base extraído a `000_initial_schema.sql` y runner de migraciones con tabla `schema_migrations`, candado y modo `--baseline`. Redes `app` y `data` (internal): el frontend no puede resolver `db` y la BD no sale a internet. `read_only`, `cap_drop: ALL` y `no-new-privileges` en backend y frontend. De paso: los límites de zod eran mayores que varias columnas (p. ej. nombre de semestre 100 contra 50), lo que daba 500; ahora coinciden. Verificado: arranque en orden, regresión 28/28 a través de nginx, 400 con un nombre de 60 caracteres y datos intactos tras `down`/`up`. **Fase 1 cerrada.**
- **2026-12-26** — Arranca la Fase 2. Hecho: 66 pruebas del backend (autenticación, aislamiento entre usuarios, CRUD, validación, errores) contra una MySQL real en RAM, y el workflow de CI con tres jobs. Decisiones: la CI usa la misma base de pruebas que la PC (`npm run test:db`), arranca el stack completo en vez de solo construir las imágenes, y fija las actions por SHA. Verificado: quitar un filtro `user_id` o la comprobación de contraseña hace fallar las pruebas; los pasos corren en Linux desde una copia limpia. Encontrado y sin corregir: se puede crear una materia en el semestre de otro usuario, y `POST /api/schedule/grid` sin `end_time` da 500.
- **2026-12-26** — La CI corrió en verde en GitHub (un primer fallo fue un 502 de Docker Hub: se relanzó el job). Corregidos los dos bugs encontrados al escribir las pruebas: crear una materia exige que el semestre sea propio (404 si no) y `end_time` es obligatoria en el horario (400 en vez de 500). Primero se escribieron las pruebas, se vieron fallar y luego se corrigió.
- **2026-12-26** — Hecho: escaneo de seguridad. `npm audit fix` dejó en 0 los dos paquetes (8 vulnerabilidades en el backend y 20 en el frontend) sin tocar `package.json`. Trivy encontró 13 en la imagen del backend y 33 en la del frontend, todas en paquetes de Alpine de la imagen base: se corrigen con `apk upgrade` al construir. Decisiones: solo bloquea lo alto o crítico que ya tiene arreglo; se escanea también cada semana porque las vulnerabilidades aparecen sin que cambie el código; Trivy va fijado por digest (en marzo de 2026 comprometieron sus etiquetas). Node sube a 22.24.0. Al actualizar, `mysql2` 3.27 dejó de conectar en Docker (`caching_sha2_password` sin TLS); las pruebas no lo vieron porque el healthcheck de su base ya había iniciado sesión, y sí lo detectó el arranque del stack completo. Corregido con `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` y cambiando ese healthcheck.
- **2026-12-26** — Hecho: `main` protegida con un ruleset (solo por PR, siete comprobaciones obligatorias, sin force-push ni borrado, sin excepciones para el dueño). Termina la Fase 2. Ejercicio: una prueba rota a propósito, localizada en el log de la CI y corregida con otro commit. Pendiente: revisar los primeros PR de Dependabot.
