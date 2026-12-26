/**
 * PostgreSQL local, sans rien installer sur le Mac : les données vivent dans .base-locale/.
 *   node outils/base-locale.mjs              démarre et reste ouvert
 *   node outils/base-locale.mjs -- <cmd>     démarre si besoin, lance la commande, puis s'arrête
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const PORT = Number(process.env.BASE_PORT ?? 54329);
const DOSSIER = path.resolve(import.meta.dirname, "../.base-locale");
export const adresse = (base) => `postgresql://postgres:local@127.0.0.1:${PORT}/${base}`;
const ouvert = () => new Promise((ok) => { const s = net.connect(PORT, "127.0.0.1", () => { s.destroy(); ok(true); }); s.on("error", () => ok(false)); });

/** Rend une fonction d'arrêt, ou null si la base tournait déjà. */
export async function demarrerBase() {
  if (await ouvert()) return null;
  const pg = new EmbeddedPostgres({ databaseDir: DOSSIER, user: "postgres", password: "local", port: PORT, persistent: true, initdbFlags: ["--encoding=UTF8", "--locale=C"], postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", "max_connections=200"], onLog: () => {}, onError: (e) => { if (/FATAL|PANIC/.test(String(e))) console.error(String(e)); } });
  if (!fs.existsSync(path.join(DOSSIER, "PG_VERSION"))) await pg.initialise();
  await pg.start();
  await pg.createDatabase("idz_local").catch(() => {});
  return () => pg.stop();
}

if (import.meta.filename === process.argv[1]) {
  const arreter = await demarrerBase();
  const i = process.argv.indexOf("--");
  const commande = i > 0 ? process.argv.slice(i + 1) : null;
  if (commande) {
    const p = spawn(commande[0], commande.slice(1), { stdio: "inherit", env: { ...process.env, BASE_PORT: String(PORT) } });
    const code = await new Promise((ok) => p.on("exit", (c) => ok(c ?? 1)));
    await arreter?.();
    process.exit(code);
  }
  console.log(`Base locale prête sur le port ${PORT}. Ctrl+C pour arrêter.`);
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, async () => { await arreter?.(); process.exit(0); });
  setInterval(() => {}, 1 << 30);
}
