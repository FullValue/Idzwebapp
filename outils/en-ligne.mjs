/**
 * Prépare la mise en ligne : complète .env.en-ligne, envoie les variables à Vercel et programme
 * la tâche des 15 minutes dans Supabase (la formule gratuite de Vercel n'en accepte qu'une par jour).
 * Relançable sans risque. N'affiche jamais une valeur.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

process.chdir(path.resolve(import.meta.dirname, ".."));
const F = ".env.en-ligne", APP = "https://idz-fidelite.vercel.app", SITE = "https://idzfragrances.fr";
const lire = (f) => (fs.existsSync(f) ? Object.fromEntries(fs.readFileSync(f, "utf8").split("\n").map((l) => /^([A-Z_]+)="(.*)"$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]])) : {});
const local = lire(".env.local"), v = lire(F);
// Clés propres au site en ligne : jamais celles de l'essai local, et jamais remplacées ensuite.
const ajouts = {
  CHIFFREMENT_CLE: randomBytes(32).toString("base64"), CRON_SECRET: randomBytes(32).toString("hex"), APP_URL_PUBLIQUE: APP, SITE_URL_PUBLIQUE: SITE,
  ...Object.fromEntries(Object.entries(local).filter(([k]) => k.startsWith("APPLE_WALLET_"))),
};
const manque = Object.entries(ajouts).filter(([k, x]) => x && !v[k]);
if (manque.length) fs.appendFileSync(F, manque.map(([k, x]) => `${k}="${x}"\n`).join(""), { mode: 0o600 });
fs.chmodSync(F, 0o600);
Object.assign(v, Object.fromEntries(manque));

const envoyer = ([nom, valeur]) => new Promise((ok) => {
  const p = spawn("vercel", ["env", "add", nom, "production", "--force"], { stdio: ["pipe", "ignore", "pipe"] });
  let err = ""; p.stderr.on("data", (d) => (err += d)); p.stdin.end(valeur);
  p.on("exit", (c) => { console.log(`${c ? "ÉCHEC" : "OK   "} ${nom}`); if (c) console.log(err.replaceAll(valeur, "…").slice(-300)); ok(!c); });
});
const envois = Object.entries(v).filter(([, x]) => x);
let bon = true;
for (let i = 0; i < envois.length; i += 4) bon = (await Promise.all(envois.slice(i, i + 4).map(envoyer))).every(Boolean) && bon;

if (!v.DATABASE_URL) console.log("Base : pas encore de DATABASE_URL (npm run base:en-ligne).");
else {
  const u = new URL(v.DATABASE_URL); u.port = "5432"; u.search = "";
  const c = new pg.Client({ connectionString: u.toString(), ssl: { rejectUnauthorized: false } });
  await c.connect();
  await c.query("CREATE EXTENSION IF NOT EXISTS pg_cron"); await c.query("CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions");
  // Le secret reste chiffré dans le coffre de Supabase ; la tâche le lit au moment d'appeler l'app.
  const { rows } = await c.query("SELECT id FROM vault.secrets WHERE name = 'fidelite_cron'");
  if (rows.length) await c.query("SELECT vault.update_secret($1, $2)", [rows[0].id, v.CRON_SECRET]); else await c.query("SELECT vault.create_secret($1, 'fidelite_cron')", [v.CRON_SECRET]);
  await c.query("SELECT cron.schedule('fidelite', '*/15 * * * *', $1)", [`SELECT net.http_get(url := '${APP}/api/taches/fidelite', headers := jsonb_build_object('Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'fidelite_cron')), timeout_milliseconds := 60000)`]);
  await c.end();
  console.log("OK    tâche toutes les 15 minutes");
}
process.exit(bon ? 0 : 1);
