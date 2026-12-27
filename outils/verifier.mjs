/** Toutes les vérifications, lancées en même temps. Code de sortie 0 = tout est bon. */
import { spawn } from "node:child_process";
const lancer = (nom, ...cmd) => new Promise((ok) => { const p = spawn(cmd[0], cmd.slice(1), { stdio: ["ignore", "pipe", "pipe"] }); let s = ""; p.stdout.on("data", (d) => (s += d)); p.stderr.on("data", (d) => (s += d)); p.on("exit", (c) => { console.log(`${c ? "ÉCHEC" : "OK   "} ${nom}`); if (c) console.log(s.slice(-4000)); ok(!c); }); });
const r = await Promise.all([lancer("style", "npx", "eslint", "."), lancer("tests unitaires et thème", "npx", "vitest", "run"), lancer("tests avec la base", "npm", "run", "-s", "test:integration"), lancer("construction", "npx", "next", "build").then(async (ok) => (await lancer("types", "npx", "tsc", "--noEmit")) && ok)]); // types après : la construction réécrit .next/types
process.exit(r.every(Boolean) ? 0 : 1);
