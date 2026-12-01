// env debe cargarse antes que nada: valida la configuración y aborta si falta algo.
const config = require("./config/env");
const app = require("./app");
const bd = require("./config/db");
const logger = require("./config/logger");

const server = app.listen(config.port, () => {
  logger.info({ port: config.port, env: config.nodeEnv }, "Servidor iniciado");
});

bd.testConnection();

// Apagado ordenado. `docker stop` (y cada despliegue) manda SIGTERM y espera 10 s antes
// de matar el proceso a la fuerza. En ese tiempo: dejamos de aceptar conexiones,
// terminamos las peticiones en curso y cerramos el pool de MySQL. Sin esto, un
// despliegue cortaría a la mitad las peticiones de los usuarios.
// Ojo: dentro de Docker node es el proceso 1 (PID 1) y Linux NO le aplica el
// comportamiento por defecto de SIGTERM; sin este handler, docker stop siempre
// esperaría los 10 s completos.
const shutdown = (signal) => {
  logger.info({ signal }, "Apagando el servidor");

  // Si algo se cuelga, salimos antes de que Docker nos mate sin avisar
  setTimeout(() => {
    logger.error("El apagado tardó demasiado; se fuerza la salida");
    process.exit(1);
  }, 8000).unref();

  server.close(async () => {
    await bd.pool.end();
    logger.info("Servidor detenido");
    process.exit(0);
  });
  server.closeIdleConnections();
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT")); // Ctrl+C en la terminal

// Errores que escaparon de todo (p. ej. una promesa sin await que falla fuera de una
// petición). El proceso queda en un estado desconocido: se registra y se termina, y
// quien lo supervisa (nodemon ahora, Docker en la Fase 1) lo vuelve a levantar.
process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason }, "Promesa rechazada sin manejar");
  logger.flush(); // vaciar el buffer antes de salir para no perder este último log
  process.exit(1);
});

process.on("uncaughtException", (error) => {
  logger.fatal({ err: error }, "Excepción no capturada");
  logger.flush();
  process.exit(1);
});
