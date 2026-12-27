/** Choisit ou change le code PIN de l'app. Toutes les sessions ouvertes sont fermées. */
import { createInterface } from "node:readline";
import { definirPin, pinInvalide } from "@/lib/auth/pin";
import { prisma } from "@/lib/db";

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
async function principal() {
  const pin = await new Promise<string>((ok) => rl.question("Code PIN (4 à 12 chiffres) : ", (r) => ok(r.trim()))), faux = pinInvalide(pin);
  if (faux) throw new Error(faux);
  await definirPin(pin);
  console.log("Code PIN enregistré. Tu peux ouvrir l'app.");
}
principal().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => { rl.close(); void prisma.$disconnect(); });
