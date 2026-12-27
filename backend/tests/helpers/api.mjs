// Utilidades para las pruebas. La app se carga con require (es CommonJS) para que toda
// la prueba comparta una única instancia de la app y del pool de MySQL.
import { createRequire } from "node:module";
import { randomInt, randomUUID } from "node:crypto";
import request from "supertest";

const require = createRequire(import.meta.url);

export const app = require("../../src/app.js");
export const { pool } = require("../../src/config/db.js");
export const config = require("../../src/config/env.js");

export const PASSWORD = "Contrasena-de-prueba-1";

export const uniqueEmail = () => `${randomUUID()}@example.com`;

// El rate limit cuenta por IP: cada usuario de prueba "viene" de una distinta
export const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

export const register = (body, ip = randomIp()) =>
    request(app).post("/api/auth/register").set("X-Forwarded-For", ip).send(body);

export const login = (body, ip = randomIp()) =>
    request(app).post("/api/auth/login").set("X-Forwarded-For", ip).send(body);

// Registra un usuario y devuelve un cliente que envía su token en cada petición:
//   const ana = await createUser();  await ana.get("/api/todos");
export const createUser = async () => {
    const email = uniqueEmail();
    const res = await register({ name: "Usuario de prueba", email, password: PASSWORD });
    if (res.status !== 201) throw new Error(`No se pudo registrar: ${res.status} ${res.text}`);

    const { token, user } = res.body;
    const send = (method) => (url, body) => {
        const req = request(app)[method](url).set("Authorization", `Bearer ${token}`);
        return body === undefined ? req : req.send(body);
    };
    return { ...user, token, get: send("get"), post: send("post"), put: send("put"), delete: send("delete") };
};

// Crea un semestre con una materia para ese usuario
export const createSubject = async (user) => {
    const semester = await user.post("/api/semesters", { name: "Semestre 1", period: "2026-1" });
    const semesterId = semester.body.semesterId;
    const subject = await user.post(`/api/semesters/${semesterId}/subjects`, { name: "Cálculo" });
    if (subject.status !== 201) throw new Error(`No se pudo crear la materia: ${subject.status} ${subject.text}`);
    return { semesterId, subjectId: subject.body.subjectId };
};
