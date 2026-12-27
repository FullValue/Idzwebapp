/**
 * Prépare la base Supabase : tables, API publique fermée, vérification. Relançable sans risque.
 * Lit DATABASE_URL dans .env.en-ligne (jamais dans git) et n'affiche jamais l'adresse.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

process.chdir(path.resolve(import.meta.dirname, ".."));
const stop = (m) => { console.error(m); process.exit(1); };
const F = ".env.en-ligne";
if (!fs.existsSync(F)) stop(`Crée d'abord le fichier ${F} avec une ligne : DATABASE_URL="…" (Supabase > Connect > Transaction pooler).`);
process.loadEnvFile(F);
let url;
try { url = new URL(process.env.DATABASE_URL ?? ""); } catch { stop("DATABASE_URL est vide ou mal copiée. Un mot de passe avec des signes spéciaux doit être encodé."); }
const local = ["127.0.0.1", "localhost"].includes(url.hostname);
if (/\[.*\]/.test(decodeURIComponent(url.password))) stop("Remplace [YOUR-PASSWORD] par le mot de passe de la base.");
if (!local && !url.hostname.endsWith(".pooler.supabase.com")) stop("Copie l'adresse « Transaction pooler » de Supabase, pas la connexion directe.");
// Même hôte, port 5432 : connexion gardée ouverte, nécessaire pour créer les tables.
if (url.port === "6543") url.port = "5432";
if (!local) url.searchParams.set("sslmode", "require");
execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: ["ignore", "ignore", "inherit"] });

url.searchParams.delete("sslmode");
const c = new pg.Client({ connectionString: url.toString(), ssl: local ? undefined : { rejectUnauthorized: false } });
await c.connect();
const { rows: ouvertes } = await c.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity");
const { rows: droits } = await c.query("SELECT DISTINCT table_name FROM information_schema.role_table_grants WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated')");
const { rows: [{ n }] } = await c.query("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'");
await c.end();
if (ouvertes.length || droits.length) stop(`Tables encore ouvertes au public : ${[...ouvertes.map((t) => t.tablename), ...droits.map((t) => t.table_name)].join(", ")}`);
console.log(`Base prête : ${n} tables, toutes fermées au public. Ensuite : npm run compte:en-ligne`);
