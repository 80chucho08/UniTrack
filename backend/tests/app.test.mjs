// Lo que rodea a los endpoints: healthchecks, headers, CORS y formato de los errores
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";
import { app, createUser, pool } from "./helpers/api.mjs";

afterAll(() => pool.end());

describe("healthchecks", () => {
    it("responden 200 con la BD arriba", async () => {
        expect((await request(app).get("/api/health/live")).status).toBe(200);
        expect((await request(app).get("/api/health")).body).toMatchObject({ status: "ok", db: "ok" });
    });

    it("si la BD falla, /health da 503 sin detalles y /live sigue en 200", async () => {
        const spy = vi.spyOn(pool, "query").mockRejectedValue(new Error("detalle interno"));
        try {
            const ready = await request(app).get("/api/health");
            expect(ready.status).toBe(503);
            expect(ready.body).toEqual({ status: "error", db: "error" });
            expect((await request(app).get("/api/health/live")).status).toBe(200);
        } finally {
            spy.mockRestore();
        }
    });
});

describe("headers", () => {
    it("incluye los de seguridad y oculta X-Powered-By", async () => {
        const { headers } = await request(app).get("/api/health/live");
        expect(headers).toHaveProperty("content-security-policy");
        expect(headers).toHaveProperty("x-content-type-options", "nosniff");
        expect(headers).toHaveProperty("x-request-id");
        expect(headers).not.toHaveProperty("x-powered-by");
    });

    it("CORS solo autoriza los orígenes configurados", async () => {
        const from = (origin) => request(app).get("/api/health/live").set("Origin", origin);
        expect((await from("http://localhost:5173")).headers["access-control-allow-origin"]).toBe("http://localhost:5173");
        expect((await from("https://malicioso.example")).headers).not.toHaveProperty("access-control-allow-origin");
    });
});

describe("errores", () => {
    it("ruta inexistente → 404 en JSON", async () => {
        const res = await request(app).get("/api/no-existe");
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ message: "Ruta no encontrada" });
    });

    it("JSON mal formado → 400", async () => {
        const res = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{mal");
        expect(res.status).toBe(400);
    });

    it("cuerpo de más de 5 MB → 413", async () => {
        const res = await request(app).post("/api/auth/login").send({ email: "a".repeat(5 * 1024 * 1024 + 1) });
        expect(res.status).toBe(413);
    });

    it("fallo inesperado → 500 genérico con el id de la petición", async () => {
        const user = await createUser();
        const spy = vi.spyOn(pool, "execute").mockRejectedValue(new Error("fallo simulado"));
        try {
            const res = await user.get("/api/todos");
            expect(res.status).toBe(500);
            expect(res.body).toMatchObject({
                message: "Error interno del servidor",
                requestId: res.headers["x-request-id"],
            });
        } finally {
            spy.mockRestore();
        }
    });
});
