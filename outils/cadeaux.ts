/** Met en place les cadeaux du programme IDZ. Ensuite, tout se change dans l'app, page « Cadeaux ». Relancé, il ne change rien. */
import { prisma } from "@/lib/db";
import { lireProgramme } from "@/lib/fidelite/cartes";
import type { IconePalier } from "@/lib/fidelite/domaine";

/** Points, cadeau, remise au choix (%), dès (€ d'achat), image. */
const CADEAUX: [number, string, number, number, IconePalier][] = [
  [200, "Échantillon", 5, 100, "ECHANTILLONS"],
  [400, "Format voyage 10 ml", 5, 100, "VOYAGE"],
  [600, "Arts & Odeurs", 10, 100, "FLACON"],
  [800, "Maison Fragranza", 10, 100, "FLACON"],
  [1000, "Les Princes du Golfe 50 ml", 10, 150, "FLACON"],
  [1200, "Decante", 10, 150, "FLACON"],
  [1400, "Atelier des Fèves", 15, 150, "FLACON"],
  [1600, "Maison Maya", 15, 150, "FLACON"],
  [1800, "Antidote Studio", 20, 200, "FLACON"],
  [2000, "Placebo", 25, 200, "FLACON"],
];

async function principal() {
  const connus = (await lireProgramme()).paliers;
  if (CADEAUX.every(([, l]) => connus.some((p) => p.libelle === l))) return console.log("Les cadeaux sont déjà en place : rien changé.");
  await prisma.$transaction([
    prisma.palier.updateMany({ where: { actif: true }, data: { actif: false } }),
    prisma.palier.createMany({ data: CADEAUX.map(([points, libelle, remise, remiseDes, icone]) => ({ points, libelle, remise, remiseDes, icone })) }),
    prisma.carte.updateMany({ data: { majLe: new Date() } }),
  ]);
  console.log(`${CADEAUX.length} cadeaux en place.`);
}
principal().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => void prisma.$disconnect());
