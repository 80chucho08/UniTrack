# syntax=docker/dockerfile:1
#
# Imagen de producción del frontend de UniTrack: build de Vite servido por nginx.
#   Construir:  docker build -t unitrack-frontend ./frontend
#   Correr:     docker run -p 8080:8080 unitrack-frontend
#
# Multi-stage: Node solo se usa para COMPILAR. La imagen final no tiene Node,
# ni node_modules, ni el código fuente: solo nginx y los archivos estáticos.

ARG NODE_IMAGE=node:22.24.0-alpine3.24
# Variante "unprivileged" de nginx: corre como usuario nginx (no root) en el puerto 8080
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.31.7-alpine3.24

# ---------- Etapa 1: compilar ----------
FROM ${NODE_IMAGE} AS build
WORKDIR /app

# Dependencias primero (capa cacheada mientras no cambie el lock).
# Aquí SÍ hacen falta las devDependencies: TypeScript, Vite, Tailwind...
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Las variables VITE_* se incrustan en el JavaScript al COMPILAR, no al correr.
# Por defecto "/api": el navegador llama al mismo origen y nginx reenvía al backend
# (sin CORS). Nunca pases secrets aquí: terminan en el bundle que descarga cualquiera.
ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}

RUN npm run build

# ---------- Etapa 2: servir ----------
FROM ${NGINX_IMAGE} AS runtime

# Parches de seguridad de Alpine publicados DESPUÉS de que se creara la imagen base
# (que se reconstruye cada varias semanas). Docker cachea esta capa: para traer parches
# nuevos en tu PC, construye con "docker compose build --no-cache".
# Instalar paquetes requiere root; después se vuelve al usuario sin privilegios.
USER root
RUN apk upgrade --no-cache
USER nginx

# Configuración propia (reemplaza la de ejemplo de la imagen)
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf

# Solo el resultado del build
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
