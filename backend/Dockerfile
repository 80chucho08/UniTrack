# syntax=docker/dockerfile:1
#
# Imagen de producción del backend de UniTrack.
#   Construir:  docker build -t unitrack-backend ./backend
#   Correr:     docker run --env-file backend/.env -p 3000:3000 unitrack-backend
#
# Multi-stage: la etapa "deps" instala dependencias; la final solo copia lo
# necesario para ejecutar. Lo que no está en la imagen final no se puede explotar.

# Versión FIJA (no "latest" ni "22-alpine"): la misma imagen hoy y dentro de un año.
# Actualizarla es un cambio consciente (más adelante, Dependabot abrirá el PR).
ARG NODE_IMAGE=node:22.24.0-alpine3.24

# ---------- Etapa 1: dependencias de producción ----------
FROM ${NODE_IMAGE} AS deps
WORKDIR /app

# Primero SOLO los package*.json: Docker cachea esta capa y, mientras no cambien
# las dependencias, no vuelve a ejecutar npm ci aunque cambie el código.
COPY package.json package-lock.json ./

# npm ci: instala exactamente lo del lock (reproducible). Sin devDependencies
# (nodemon, pino-pretty), que no deben llegar a producción.
RUN npm ci --omit=dev && npm cache clean --force

# ---------- Etapa 2: imagen final ----------
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Parches de seguridad de Alpine publicados DESPUÉS de que se creara la imagen base
# (que se reconstruye cada varias semanas). Docker cachea esta capa: para traer parches
# nuevos en tu PC, construye con "docker compose build --no-cache".
RUN apk upgrade --no-cache

# npm no hace falta para ejecutar la app: quitarlo reduce tamaño y vulnerabilidades
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

# Los archivos quedan de root y la app corre como "node": el proceso puede LEER su
# código pero no modificarlo. Si alguien lograra ejecutar código dentro, no podría
# alterar la app ni instalar nada.
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY database ./database

# Usuario sin privilegios (ya existe en la imagen oficial de Node, uid 1000)
USER node

EXPOSE 3000

# Docker pregunta cada 30 s si el proceso sigue vivo. Usa /live (sin BD): si MySQL
# cae, reiniciar la API no lo arregla. wget viene en Alpine (busybox).
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health/live || exit 1

# Forma "exec" (JSON): node es el proceso principal y recibe SIGTERM de docker stop
CMD ["node", "src/server.js"]
