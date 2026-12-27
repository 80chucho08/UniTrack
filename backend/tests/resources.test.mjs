import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSubject, createUser, pool } from "./helpers/api.mjs";

let user, subjectId, semesterId;

beforeAll(async () => {
    user = await createUser();
    ({ subjectId, semesterId } = await createSubject(user));
});

afterAll(() => pool.end());

describe("ciclo crear → editar → borrar", () => {
    it.each([
        ["notas", "notes", { title: "Límites", content: "texto" }, { title: "Derivadas" }],
        ["tareas", "todos", { title: "Ejercicios", due_date: "2026-03-01" }, { status: "completed" }],
        ["calificaciones", "grades", { name: "Parcial", value: "85", weight: 30 }, { name: "Final" }],
    ])("%s", async (_caso, resource, data, change) => {
        const list = `/api/subjects/${subjectId}/${resource}`;

        const created = await user.post(list, data);
        expect(created.status, created.text).toBe(201);
        const item = `/api/${resource}/${created.body.id}`;

        // Edición parcial: lo que no se envía se conserva
        const updated = await user.put(item, change);
        expect(updated.status, updated.text).toBe(200);
        const { updated_at: _ignored, ...before } = created.body;
        expect(updated.body).toMatchObject({ ...before, ...change });

        expect((await user.delete(item)).status).toBe(200);
        expect((await user.delete(item)).status).toBe(404);
        expect((await user.get(list)).body).toEqual([]);
    });

    it("materias", async () => {
        const { body } = await user.post(`/api/semesters/${semesterId}/subjects`, { name: "Física", credits: "8" });
        const url = `/api/subjects/${body.subjectId}`;

        const updated = await user.put(url, { teacher_name: "Dra. Ruiz" });
        expect(updated.body).toMatchObject({ name: "Física", credits: 8, teacher_name: "Dra. Ruiz" });

        expect((await user.delete(url)).status).toBe(200);
        expect((await user.get(url)).status).toBe(404);
    });

    it("no se puede crear una materia en un semestre que no existe", async () => {
        const res = await user.post("/api/semesters/99999999/subjects", { name: "Física" });
        expect(res.status, res.text).toBe(404);
    });

    it("una tarea puede no tener materia", async () => {
        const res = await user.post("/api/todos", { title: "Pagar inscripción", subject_id: "" });
        expect(res.status).toBe(201);
        expect(res.body.subject_id).toBeNull();
    });
});

describe("datos inválidos → 400", () => {
    it.each([
        ["id que no es número", "get", () => "/api/subjects/abc"],
        ["semestre sin periodo", "post", () => "/api/semesters", { name: "S1" }],
        ["calificación mayor que 100", "post", () => `/api/subjects/${subjectId}/grades`, { name: "x", value: 101, weight: 10 }],
        ["fecha imposible", "post", () => "/api/todos", { title: "x", due_date: "2026-02-30" }],
        ["estado desconocido", "put", () => "/api/todos/1", { status: "hecho" }],
        ["título más largo que la columna", "post", () => "/api/todos", { title: "a".repeat(151) }],
        ["clase sin hora de fin", "post", () => "/api/schedule/grid", { subject_id: 1, day: "Monday", start_time: "10:00" }],
        ["clase con hora de fin nula", "post", () => "/api/schedule/grid", { subject_id: 1, day: "Monday", start_time: "10:00", end_time: null }],
        ["clase que termina antes de empezar", "post", () => "/api/schedule/grid", { subject_id: 1, day: "Monday", start_time: "10:00", end_time: "09:00" }],
        ["imagen que no es imagen", "put", () => `/api/subjects/${subjectId}/header-image`, { header_image: "javascript:alert(1)" }],
    ])("%s", async (_caso, method, url, body) => {
        const res = await user[method](url(), body);
        expect(res.status, res.text).toBe(400);
        expect(res.body.message).toEqual(expect.any(String));
    });
});
