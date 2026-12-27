import { createRequire } from "node:module";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { app, config, createUser, login, PASSWORD, pool, randomIp, register, uniqueEmail } from "./helpers/api.mjs";

const require = createRequire(import.meta.url);
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

afterAll(() => pool.end());

const getHash = async (email) => {
    const [[row]] = await pool.execute("SELECT password_hash FROM users WHERE email = ?", [email]);
    return row.password_hash;
};

describe("registro", () => {
    it("crea la cuenta, inicia sesión y guarda la contraseña con bcrypt costo 12", async () => {
        const email = uniqueEmail();
        const res = await register({ name: "  Ana  ", email: email.toUpperCase(), password: PASSWORD });

        expect(res.status).toBe(201);
        expect(res.body.user).toEqual({ id: expect.any(Number), name: "Ana", email });
        expect(res.body.token).toEqual(expect.any(String));

        const hash = await getHash(email);
        expect(bcrypt.getRounds(hash)).toBe(12);
        expect(await bcrypt.compare(PASSWORD, hash)).toBe(true);
    });

    it("rechaza un correo ya registrado", async () => {
        const user = await createUser();
        const res = await register({ name: "Otra", email: user.email, password: PASSWORD });
        expect(res.status).toBe(409);
    });

    it.each([
        ["correo inválido", { email: "no-es-correo" }],
        ["contraseña corta", { password: "1234567" }],
        ["contraseña de más de 72", { password: "a".repeat(73) }],
        ["nombre vacío", { name: "   " }],
        ["nombre más largo que la columna", { name: "a".repeat(101) }],
    ])("rechaza %s", async (_caso, cambio) => {
        const res = await register({ name: "Ana", email: uniqueEmail(), password: PASSWORD, ...cambio });
        expect(res.status).toBe(400);
        expect(res.body.errors).toEqual([{ field: Object.keys(cambio)[0], message: expect.any(String) }]);
    });

    it("limita los registros por IP", async () => {
        const ip = randomIp();
        for (let i = 0; i < 10; i++) expect((await register({}, ip)).status).toBe(400);
        expect((await register({}, ip)).status).toBe(429);
    });
});

describe("login", () => {
    it("devuelve un token que sirve para entrar", async () => {
        const user = await createUser();
        const res = await login({ email: user.email, password: PASSWORD });
        expect(res.status).toBe(200);

        const me = await request(app).get("/api/users/me").set("Authorization", `Bearer ${res.body.token}`);
        expect(me.status).toBe(200);
        expect(me.body.email).toBe(user.email);
    });

    it("responde lo mismo si el correo no existe que si la contraseña es incorrecta", async () => {
        const user = await createUser();
        const wrongPassword = await login({ email: user.email, password: "incorrecta" });
        const unknownEmail = await login({ email: uniqueEmail(), password: "incorrecta" });

        expect(wrongPassword.status).toBe(401);
        expect(unknownEmail.status).toBe(401);
        expect(unknownEmail.body).toEqual(wrongPassword.body);
    });

    it("actualiza los hashes antiguos de menor costo", async () => {
        const user = await createUser();
        const oldHash = await bcrypt.hash(PASSWORD, 10);
        await pool.execute("UPDATE users SET password_hash = ? WHERE id = ?", [oldHash, user.id]);

        expect((await login({ email: user.email, password: PASSWORD })).status).toBe(200);
        expect(bcrypt.getRounds(await getHash(user.email))).toBe(12);
        expect((await login({ email: user.email, password: PASSWORD })).status).toBe(200);
    });

    it("bloquea esa IP tras 10 intentos fallidos, y solo esa", async () => {
        const user = await createUser();
        const ip = randomIp();
        for (let i = 0; i < 10; i++) {
            expect((await login({ email: user.email, password: "incorrecta" }, ip)).status).toBe(401);
        }
        // Ni con la contraseña correcta
        expect((await login({ email: user.email, password: PASSWORD }, ip)).status).toBe(429);
        expect((await login({ email: user.email, password: PASSWORD })).status).toBe(200);
    });
});

describe("token", () => {
    const me = (header) => {
        const req = request(app).get("/api/users/me");
        return header ? req.set("Authorization", header) : req;
    };
    const payload = { id: 1, email: "a@example.com" };

    it.each([
        ["falta", undefined],
        ["no es un JWT", "Bearer basura"],
        ["está firmado con otro secreto", `Bearer ${jwt.sign(payload, "otro-secreto")}`],
        ["está vencido", `Bearer ${jwt.sign(payload, config.jwtSecret, { expiresIn: -1 })}`],
        ["no trae firma (alg none)", `Bearer ${jwt.sign(payload, "", { algorithm: "none" })}`],
    ])("responde 401 si %s", async (_caso, header) => {
        expect((await me(header)).status).toBe(401);
    });

    it("el perfil nunca incluye el hash de la contraseña", async () => {
        const user = await createUser();
        const res = await user.get("/api/users/me");
        expect(Object.keys(res.body).sort()).toEqual(["created_at", "email", "id", "name"]);
    });
});
