import { execFileSync } from "node:child_process";
import pg from "pg";

const PORT = process.env.BASE_PORT ?? "54329";
const adresse = (b: string) => `postgresql://postgres:local@127.0.0.1:${PORT}/${b}`;
async function sql(...requetes: string[]) {
  const c = new pg.Client({ connectionString: adresse("postgres") });
  await c.connect();
  for (const r of requetes) await c.query(r);
  await c.end();
}
const nettoyer = async () => {
  const c = new pg.Client({ connectionString: adresse("postgres") });
  await c.connect();
  const { rows } = await c.query<{ datname: string }>("SELECT datname FROM pg_database WHERE datname LIKE 'test\\_%'");
  for (const r of rows) await c.query(`DROP DATABASE IF EXISTS "${r.datname}" WITH (FORCE)`);
  await c.end();
};
export default async function preparer() {
  await nettoyer();
  await sql('CREATE DATABASE "test_modele"');
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: adresse("test_modele") }, stdio: "pipe" });
  return nettoyer;
}
