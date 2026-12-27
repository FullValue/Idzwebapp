/**
 * Prépare la base Supabase : tables, API publique fermée, vérification. Relançable sans risque.
 * Demande le mot de passe la première fois, garde l'adresse dans .env.en-ligne (jamais dans git) et ne l'affiche jamais.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import pg from "pg";

process.chdir(path.resolve(import.meta.dirname, ".."));
const stop = (m) => { console.error(m); process.exit(1); };
const F = ".env.en-ligne", PROJET = "ugcwqacgzxvwqxxedgoq", HOTE = "aws-1-eu-west-1.pooler.supabase.com";
/** Enlève seulement l'adresse de la base : les autres clés du fichier restent. */
const retirer = () => { if (fs.existsSync(F)) fs.writeFileSync(F, fs.readFileSync(F, "utf8").split("\n").filter((l) => !l.startsWith("DATABASE_URL=")).join("\n"), { mode: 0o600 }); };
/** Demande le mot de passe sans l'afficher, puis écrit l'adresse complète pour ce Mac seulement. */
async function demander() {
  if (!process.stdin.isTTY) stop("À lancer dans un terminal : la commande demande le mot de passe de la base.");
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const q = "Colle le mot de passe de la base Supabase, puis Entrée (rien ne s'affiche) : ";
  // La question reste visible si la fenêtre change de taille ; la saisie, jamais.
  const mdp = await new Promise((ok) => { rl.question(q, ok); rl._writeToOutput = (t) => { if (t.includes(q)) process.stdout.write(q); }; });
  rl.close(); console.log(mdp ? "\nReçu. Connexion à la base…" : "");
  if (!mdp) stop("Mot de passe vide, rien n'a été enregistré.");
  retirer();
  fs.appendFileSync(F, `DATABASE_URL="postgresql://postgres.${PROJET}:${encodeURIComponent(mdp)}@${HOTE}:6543/postgres"\n`, { mode: 0o600 });
}
if (!fs.existsSync(F) || !/^DATABASE_URL="?postgres/m.test(fs.readFileSync(F, "utf8"))) await demander();
process.loadEnvFile(F);
let url;
try { url = new URL(process.env.DATABASE_URL ?? ""); } catch { stop("DATABASE_URL est vide ou mal copiée. Un mot de passe avec des signes spéciaux doit être encodé."); }
const local = ["127.0.0.1", "localhost"].includes(url.hostname);
if (/\[YOUR/.test(decodeURIComponent(url.password))) stop("Remplace [YOUR-PASSWORD] par le mot de passe de la base.");
if (!local && !url.hostname.endsWith(".pooler.supabase.com")) stop("Copie l'adresse « Transaction pooler » de Supabase, pas la connexion directe.");
// Même hôte, port 5432 : connexion gardée ouverte, nécessaire pour créer les tables.
if (url.port === "6543") url.port = "5432";
if (!local) url.searchParams.set("sslmode", "require");
const pourPg = new URL(url);
pourPg.searchParams.delete("sslmode");
const c = new pg.Client({ connectionString: pourPg.toString(), ssl: local ? undefined : { rejectUnauthorized: false } });
await c.connect().catch((e) => {
  if (e.code === "28P01" || /password|SASL/i.test(e.message)) { retirer(); stop("Mot de passe refusé par Supabase. Relance la commande pour le retaper."); }
  stop(`Connexion impossible (${e.code ?? "réseau"}).`);
});
execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: ["ignore", "ignore", "inherit"] });
const { rows: ouvertes } = await c.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity");
const { rows: droits } = await c.query("SELECT DISTINCT table_name FROM information_schema.role_table_grants WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated')");
const { rows: [{ n }] } = await c.query("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'");
await c.end();
if (ouvertes.length || droits.length) stop(`Tables encore ouvertes au public : ${[...ouvertes.map((t) => t.tablename), ...droits.map((t) => t.table_name)].join(", ")}`);
console.log(`Base prête : ${n} tables, toutes fermées au public. Ensuite : npm run en-ligne`);
