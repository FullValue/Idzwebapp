import path from "node:path";
import { defineConfig } from "vitest/config";

/** Chaque fichier de test a sa propre base, copiée d'un modèle : ils tournent en même temps sans se gêner. */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, ".") } },
  test: { include: ["tests/integration/**/*.test.ts"], environment: "node", globalSetup: ["tests/integration/modele.ts"], setupFiles: ["tests/integration/base.ts"], maxWorkers: 4, testTimeout: 20_000, hookTimeout: 40_000, env: { CHIFFREMENT_CLE: Buffer.alloc(32, 7).toString("base64"), CRON_SECRET: "secret-de-test" } },
});
