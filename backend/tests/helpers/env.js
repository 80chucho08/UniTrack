// Variables con las que corren las pruebas. TODAS explícitas: si faltara una, dotenv
// la tomaría de backend/.env. Los valores por defecto son los de docker-compose.test.yml;
// se pueden cambiar con TEST_DB_* .
const env = {
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    DB_HOST: process.env.TEST_DB_HOST || "127.0.0.1",
    DB_PORT: process.env.TEST_DB_PORT || "3307",
    DB_USER: process.env.TEST_DB_USER || "root",
    DB_PASSWORD: process.env.TEST_DB_PASSWORD || "unitrack-test",
    DB_NAME: process.env.TEST_DB_NAME || "unitrack_test",
    JWT_SECRET: "solo-para-pruebas-no-es-un-secreto-real",
    CORS_ORIGIN: "http://localhost:5173",
    // Permite simular IPs distintas con X-Forwarded-For (ver api.mjs → randomIp)
    TRUST_PROXY: "1",
};

// La base se BORRA en cada corrida: solo se acepta un nombre inequívocamente de pruebas
if (!/^\w+_test$/.test(env.DB_NAME)) {
    throw new Error(`TEST_DB_NAME debe terminar en "_test" (recibido: ${env.DB_NAME})`);
}

module.exports = env;
