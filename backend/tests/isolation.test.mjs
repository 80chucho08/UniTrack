// La regla más importante de la app: nadie ve ni toca los datos de otro usuario.
// Ana es la dueña de todo; Beto intenta acceder con su propio token (válido).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSubject, createUser, pool } from "./helpers/api.mjs";

let ana, beto;
const ids = {};

const create = async (url, body) => {
    const res = await ana.post(url, body);
    expect(res.status, res.text).toBe(201);
    return res.body.id ?? res.body.insertedId;
};

beforeAll(async () => {
    [ana, beto] = await Promise.all([createUser(), createUser()]);
    Object.assign(ids, await createSubject(ana));
    ids.note = await create(`/api/subjects/${ids.subjectId}/notes`, { title: "Nota de Ana" });
    ids.todo = await create(`/api/subjects/${ids.subjectId}/todos`, { title: "Tarea de Ana" });
    ids.grade = await create(`/api/subjects/${ids.subjectId}/grades`, { name: "Parcial", value: 90, weight: 30 });
    ids.schedule = await create("/api/schedule/grid", {
        subject_id: ids.subjectId, day: "Monday", start_time: "08:00", end_time: "10:00",
    });
});

afterAll(() => pool.end());

describe("Beto recibe 404 con los recursos de Ana", () => {
    it.each([
        ["leer la materia", "get", () => `/api/subjects/${ids.subjectId}`],
        ["editar la materia", "put", () => `/api/subjects/${ids.subjectId}`, { name: "Robada" }],
        ["cambiar la imagen", "put", () => `/api/subjects/${ids.subjectId}/header-image`, { header_image: null }],
        ["borrar la materia", "delete", () => `/api/subjects/${ids.subjectId}`],
        ["crear una materia en su semestre", "post", () => `/api/semesters/${ids.semesterId}/subjects`, { name: "Intrusa" }],
        ["leer sus notas", "get", () => `/api/subjects/${ids.subjectId}/notes`],
        ["crear una nota", "post", () => `/api/subjects/${ids.subjectId}/notes`, { title: "x" }],
        ["editar una nota", "put", () => `/api/notes/${ids.note}`, { title: "x" }],
        ["borrar una nota", "delete", () => `/api/notes/${ids.note}`],
        ["leer sus tareas", "get", () => `/api/subjects/${ids.subjectId}/todos`],
        ["crear una tarea", "post", () => `/api/subjects/${ids.subjectId}/todos`, { title: "x" }],
        ["crear una tarea desde la página global", "post", () => "/api/todos", () => ({ title: "x", subject_id: ids.subjectId })],
        ["editar una tarea", "put", () => `/api/todos/${ids.todo}`, { status: "completed" }],
        ["borrar una tarea", "delete", () => `/api/todos/${ids.todo}`],
        ["leer sus calificaciones", "get", () => `/api/subjects/${ids.subjectId}/grades`],
        ["crear una calificación", "post", () => `/api/subjects/${ids.subjectId}/grades`, { name: "x", value: 1, weight: 1 }],
        ["editar una calificación", "put", () => `/api/grades/${ids.grade}`, { value: 0 }],
        ["borrar una calificación", "delete", () => `/api/grades/${ids.grade}`],
        ["poner la materia en su horario", "post", () => "/api/schedule/grid", () => ({ subject_id: ids.subjectId, day: "Monday", start_time: "08:00", end_time: "09:00" })],
        ["borrar una clase del horario", "delete", () => `/api/schedule/grid/${ids.schedule}`],
    ])("%s", async (_caso, method, url, body) => {
        const res = await beto[method](url(), typeof body === "function" ? body() : body);
        expect(res.status, res.text).toBe(404);
    });
});

it.each([
    ["semestres", () => "/api/semesters"],
    ["materias", () => "/api/subjects"],
    ["materias del semestre de Ana", () => `/api/semesters/${ids.semesterId}/subjects`],
    ["tareas", () => "/api/todos"],
    ["horario", () => "/api/schedule/grid"],
    ["materias para el horario", () => `/api/schedule/subjects/${ids.semesterId}`],
    ["horario de la materia de Ana", () => `/api/schedule/subject/${ids.subjectId}`],
])("la lista de %s es de cada usuario", async (_caso, url) => {
    const [own, other] = [await ana.get(url()), await beto.get(url())];
    expect(own.body).toHaveLength(1); // si Ana tampoco viera nada, la prueba no probaría nada
    expect(other.status).toBe(200);
    expect(other.body).toEqual([]);
});

it("los datos de Ana quedan intactos después de los intentos de Beto", async () => {
    const [subject, notes, todos, grades] = await Promise.all([
        ana.get(`/api/subjects/${ids.subjectId}`),
        ana.get(`/api/subjects/${ids.subjectId}/notes`),
        ana.get(`/api/subjects/${ids.subjectId}/todos`),
        ana.get(`/api/subjects/${ids.subjectId}/grades`),
    ]);
    expect(subject.body.name).toBe("Cálculo");
    expect(notes.body.map((n) => n.title)).toEqual(["Nota de Ana"]);
    expect(todos.body.map((t) => [t.title, t.status])).toEqual([["Tarea de Ana", "pending"]]);
    expect(grades.body.map((g) => Number(g.value))).toEqual([90]);
});
