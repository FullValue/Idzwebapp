/** Fausses données pour l'essai local. Refuse de toucher une base qui n'est pas sur ce Mac. */
import { creerAcces, definirPin, pinDefini } from "@/lib/auth/appareils";
import { prisma } from "@/lib/db";
import { ajusterPoints, crediterMontant, inscrire, lireProgramme, remettreRecompense } from "@/lib/fidelite/cartes";
import { alignerCommande } from "@/lib/fidelite/commandes";
import { traiterFile } from "@/lib/fidelite/messages";

if (!/@(127\.0\.0\.1|localhost):/.test(process.env.DATABASE_URL ?? "") || process.env.NODE_ENV === "production") throw new Error("Démo réservée à la base locale.");

/** Code d'essai, valable seulement en local. En ligne, il se choisit avec « npm run appareil:en-ligne ». */
const PIN_ESSAI = "2468";
const CLIENTS: [string, string, number, boolean][] = [["Lina", "Moreau", 145, true], ["Sofiane", "Belkacem", 82, true], ["Camille", "Durand", 520, false], ["Inès", "Haddad", 1050, true], ["Thomas", "Leroy", 0, true], ["Awa", "Diop", 238, true], ["Julien", "Petit", 96, false], ["Nora", "Slimani", 310, true]];

async function remplir() {
  if (!(await pinDefini())) await definirPin(PIN_ESSAI);
  await prisma.utilisateur.deleteMany({ where: { appareilHash: null } });
  for (const [nom, role] of [["Direction IDZ", "DIRECTION"], ["Vendeur IDZ", "VENDEUR"]]) console.log(`  ${nom}, à ouvrir une fois : ${await creerAcces(nom, role)}`);
  console.log(`  Code PIN d'essai : ${PIN_ESSAI}`);
  await lireProgramme();
  if (await prisma.carte.count()) return console.log("Des cartes existent déjà : rien ajouté.");
  const vendeur = { nom: "Vendeur IDZ" };
  for (const [i, [prenom, nom, points, accordOffres]] of CLIENTS.entries()) {
    const r = await inscrire({ prenom, nom, accordOffres, telephone: `06 39 98 00 ${String(10 + i)}`, email: `${prenom}.${nom}@exemple.test`.normalize("NFD").replace(/[\u0300-\u036f]/g, "") }, { source: i % 3 ? "SITE" : "BOUTIQUE" });
    const carte = await prisma.carte.findUniqueOrThrow({ where: { id: r.carteId } });
    if (points > 60) {
      await alignerCommande({ id: `demo-${i}`, nom: `#10${30 + i}`, source: "SITE", creeLe: new Date(), majLe: new Date(), payee: true, annulee: false, articlesCents: 6000, encaisseCents: 6590, numeroCarte: carte.numero });
      await crediterMontant(carte.id, (points - 60) * 100 > 500_000 ? 500_000 : (points - 60) * 100, `demo-${i}-achat`, vendeur);
    }
    if (i === 2) await remettreRecompense((await prisma.recompense.findFirstOrThrow({ where: { carteId: carte.id } })).id, vendeur);
    if (i === 6) await ajusterPoints(carte.id, -6, "Correction de caisse", vendeur);
    await prisma.carte.update({ where: { id: carte.id }, data: { createdAt: new Date(Date.now() - i * 9 * 86_400_000) } });
  }
  await prisma.carte.updateMany({ where: { prenom: "Thomas" }, data: { createdAt: new Date(Date.now() - 75 * 86_400_000) } });
  await traiterFile();
  console.log(`${CLIENTS.length} clients d'essai créés.`);
}
remplir().then(() => prisma.$disconnect(), (e) => { console.error(e); process.exit(1); });
