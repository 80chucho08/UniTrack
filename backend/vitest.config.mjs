import { defineConfig } from "vitest/config";
import testEnv from "./tests/helpers/env.js";

export default defineConfig({
    test: {
        include: ["tests/**/*.test.mjs"],
        // Se aplica ANTES de cargar la app; dotenv no pisa variables ya definidas,
        // así que tu backend/.env (y tu base real) quedan fuera de las pruebas.
        env: testEnv,
        globalSetup: "./tests/helpers/globalSetup.mjs",
        // bcrypt con costo 12 es lento a propósito; en la CI hay menos CPU
        testTimeout: 15_000,
        hookTimeout: 30_000,
    },
});
