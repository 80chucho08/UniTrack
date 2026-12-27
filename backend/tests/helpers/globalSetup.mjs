// Corre una vez antes de todas las pruebas: crea la base desde cero y le aplica las
// migraciones reales. Así, una migración rota también hace fallar las pruebas.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import env from "./env.js";

const migrateScript = fileURLToPath(new URL("../../src/db/migrate.js", import.meta.url));

export default async function setup() {
    let conn;
    try {
        conn = await mysql.createConnection({
            host: env.DB_HOST,
            port: Number(env.DB_PORT),
            user: env.DB_USER,
            password: env.DB_PASSWORD,
            allowPublicKeyRetrieval: true, // base desechable y local (ver config/env.js)
        });
    } catch (error) {
        throw new Error(
            `No hay MySQL de pruebas en ${env.DB_HOST}:${env.DB_PORT}. Levántala con "npm run test:db".`,
            { cause: error }
        );
    }

    try {
        await conn.query(`DROP DATABASE IF EXISTS \`${env.DB_NAME}\``);
        await conn.query(`CREATE DATABASE \`${env.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`);
    } finally {
        await conn.end();
    }

    execFileSync(process.execPath, [migrateScript], {
        env: { ...process.env, ...env, LOG_LEVEL: "warn" },
        stdio: "inherit",
    });
}
