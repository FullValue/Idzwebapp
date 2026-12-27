/** Autorise un appareil de la direction : choisit le code PIN la première fois, puis affiche un lien secret et son QR code. */
import { createInterface } from "node:readline";
import QRCode from "qrcode";
import { creerAcces, definirPin, pinDefini, pinInvalide } from "@/lib/auth/appareils";
import { prisma } from "@/lib/db";

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
const demander = (q: string) => new Promise<string>((ok) => rl.question(q, (r) => ok(r.trim())));

async function principal() {
  if (process.argv.includes("--pin") || !(await pinDefini())) {
    const pin = await demander("Code PIN (4 à 12 chiffres) : "), faux = pinInvalide(pin);
    if (faux) throw new Error(faux);
    await definirPin(pin);
    console.log("Code PIN enregistré.");
  }
  const lien = await creerAcces(((await demander("Nom de l'appareil (Entrée = Téléphone direction) : ")) || "Téléphone direction").slice(0, 60), "DIRECTION");
  console.log(`\n${await QRCode.toString(lien, { type: "terminal", small: true, errorCorrectionLevel: "L" })}\nLis ce QR code avec ton téléphone, ou ouvre ce lien sur l'ordinateur :\n\n${lien}\n\nIl marche une seule fois, pendant 24 heures. Ne le partage pas.`);
}
principal().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => { rl.close(); void prisma.$disconnect(); });
