import { randomBytes } from "node:crypto";
import pg from "pg";
import { vi } from "vitest";

const PORT = process.env.BASE_PORT ?? "54329";
const nom = `test_${randomBytes(5).toString("hex")}`;
const c = new pg.Client({ connectionString: `postgresql://postgres:local@127.0.0.1:${PORT}/postgres` });
await c.connect();
// Deux copies du modèle au même instant se bloquent : verrou commun.
await c.query("SELECT pg_advisory_lock(42)");
await c.query(`CREATE DATABASE "${nom}" TEMPLATE "test_modele"`);
await c.end();
process.env.DATABASE_URL = `postgresql://postgres:local@127.0.0.1:${PORT}/${nom}`;

/** Travaux d'après réponse (envois), gardés pour être lancés à la main dans les tests. */
export const suites: (() => unknown)[] = [];
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (fn: () => unknown) => void suites.push(fn) }));
