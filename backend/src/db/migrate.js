// Runner de migraciones: aplica en orden los .sql de database/migrations que aún
// no se han aplicado en esta base y lo anota en la tabla schema_migrations.
//
//   npm run migrate                  aplica las pendientes
//   npm run migrate -- --baseline    marca TODAS como aplicadas sin ejecutarlas
//                                    (para una base que ya tiene el esquema, como
//                                    la MySQL local creada a mano)
//
// En Docker corre como el servicio "migrate" de docker-compose antes del backend.
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const config = require("../config/env");
const logger = require("../config/logger");

const MIGRATIONS_DIR = path.resolve(__dirname, "../../database/migrations");
const LOCK_NAME = "unitrack_migrations";

const run = async () => {
    const baseline = process.argv.includes("--baseline");

    // Conexión propia con multipleStatements: un archivo .sql trae varias sentencias.
    // La app NO usa esta opción (facilita inyección SQL); aquí el SQL es nuestro.
    const conn = await mysql.createConnection({
        host: config.db.host,
        port: config.db.port,
        user: config.db.user,
        password: config.db.password,
        database: config.db.name,
        allowPublicKeyRetrieval: config.db.allowPublicKeyRetrieval,
        multipleStatements: true,
    });

    try {
        // Candado: si arrancan dos copias a la vez, la segunda espera a la primera
        const [[{ locked }]] = await conn.query("SELECT GET_LOCK(?, 60) AS locked", [LOCK_NAME]);
        if (locked !== 1) throw new Error("No se obtuvo el candado de migraciones");

        await conn.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version VARCHAR(255) NOT NULL PRIMARY KEY,
                applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
            )`);

        const [rows] = await conn.query("SELECT version FROM schema_migrations");
        const applied = new Set(rows.map((row) => row.version));

        // Orden por nombre: por eso los archivos llevan prefijo numérico (000_, 001_...)
        const files = fs.readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith(".sql")).sort();
        const pending = files.filter((file) => !applied.has(file));

        if (pending.length === 0) {
            logger.info({ total: files.length }, "Migraciones: la base ya está al día");
            return;
        }

        for (const file of pending) {
            if (!baseline) {
                const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
                // En MySQL los CREATE/ALTER confirman solos (no hay rollback de DDL):
                // si una migración falla a la mitad, hay que revisarla a mano.
                await conn.query(sql);
            }
            await conn.query("INSERT INTO schema_migrations (version) VALUES (?)", [file]);
            logger.info({ file }, baseline ? "Migración marcada como aplicada (baseline)" : "Migración aplicada");
        }
        logger.info({ applied: pending.length }, "Migraciones terminadas");
    } finally {
        await conn.query("SELECT RELEASE_LOCK(?)", [LOCK_NAME]).catch(() => {});
        await conn.end();
    }
};

run()
    .then(() => {
        logger.flush();
        process.exit(0);
    })
    .catch((error) => {
        // Código distinto de 0: docker-compose no arranca el backend sobre una base a medias
        logger.fatal({ err: error }, "Fallaron las migraciones");
        logger.flush();
        process.exit(1);
    });
