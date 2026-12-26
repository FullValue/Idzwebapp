/** Tout l'essai local en une commande : base, faux clients, app (3100) et aperçu du site (3200). Ctrl+C arrête tout. */
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { adresse, demarrerBase } from "./base-locale.mjs";

const R = path.resolve(import.meta.dirname, "..");
process.chdir(R);
const f = path.join(R, ".env.local");
if (!fs.existsSync(f)) fs.writeFileSync(f, `# Créé par outils/local.mjs, pour ce Mac seulement. Jamais dans git.\nDATABASE_URL="${adresse("idz_local")}"\nCHIFFREMENT_CLE="${randomBytes(32).toString("base64")}"\nCRON_SECRET="${randomBytes(24).toString("hex")}"\n`, { mode: 0o600 });
const env = { ...process.env, ...Object.fromEntries(fs.readFileSync(f, "utf8").split("\n").map((l) => /^([A-Z_]+)="(.*)"$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]])) };
const arreterBase = await demarrerBase();
execFileSync("npx", ["prisma", "migrate", "deploy"], { env, stdio: ["ignore", "ignore", "inherit"] });
execFileSync("npx", ["tsx", "prisma/demo.ts"], { env, stdio: "inherit" });
const enfants = [spawn("npx", ["next", "dev", "-p", "3100"], { env, stdio: "inherit" })];
if (fs.existsSync("outils/apercu-site.mjs")) enfants.push(spawn("node", ["outils/apercu-site.mjs"], { env, stdio: "inherit" }));
console.log("\n  App de gestion : http://localhost:3100\n  Site avec la carte : http://localhost:3200\n  Accès d'essai : voir COMPTES dans prisma/demo.ts\n");
let fini = false;
const arreter = async () => { if (fini) return; fini = true; for (const e of enfants) e.kill("SIGTERM"); await arreterBase?.(); process.exit(0); };
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, arreter);
enfants[0].on("exit", arreter);
