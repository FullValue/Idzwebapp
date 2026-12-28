import { prisma, type Tx } from "@/lib/db";
import { diffuser } from "./canaux";
import { DECLENCHEURS, estDeclencheur, type ClientNotifiable, type Declencheur, type Segment } from "./domaine";
import { estOffre } from "./offres";
import { composer, heureConvenable, prochainPalier, solde } from "./parcours";

const MINUTE = 60_000;
const JOUR = 1440 * MINUTE;

/**
 * Met en file les messages des scénarios d'un événement, dans la même
 * transaction que lui : rien ne part si l'événement est annulé.
 */
export async function programmer(tx: Tx, carte: { id: string; accordOffres: boolean; arretLe: Date | null }, declencheur: Declencheur, cle: string, contexte: { cadeau?: string; remise?: string; gagnes?: number; manquants?: number } = {}) {
  const d = DECLENCHEURS[declencheur];
  if ((d.marketing && !carte.accordOffres) || (d.relance && carte.arretLe)) return 0;
  const scenarios = await tx.scenario.findMany({ where: { declencheur, actif: true }, include: { etapes: { orderBy: { ordre: "asc" } } } });
  const figer = (m: string) => m.replaceAll("{cadeau}", contexte.cadeau ?? "{cadeau}").replaceAll("{remise}", contexte.remise ?? "{remise}").replaceAll("{gagnes}", contexte.gagnes === undefined ? "{gagnes}" : String(contexte.gagnes));
  const lignes = scenarios
    .filter((s) => declencheur !== "PROCHE_PALIER" || (contexte.manquants ?? Infinity) <= (s.seuil ?? 30))
    .flatMap((s) => s.etapes.map((e) => ({ carteId: carte.id, scenarioId: s.id, declencheur, titre: figer(e.titre), message: figer(e.message), prevuLe: new Date(Date.now() + e.delaiMinutes * MINUTE), cleUnique: `${cle}:${s.id}:${e.id}` })));
  return lignes.length ? (await tx.envoi.createMany({ data: lignes, skipDuplicates: true })).count : 0;
}

/** Retire de la file les relances devenues inutiles (achat fait, cadeau remis…). */
export async function annulerPrevus(tx: Tx, carteId: string, declencheurs: Declencheur[]) {
  await tx.envoi.updateMany({ where: { carteId, statut: "PREVU", declencheur: { in: declencheurs } }, data: { statut: "ANNULE" } });
}

/** Le client arrête les offres : offres et rappels pas encore partis sont annulés. */
export async function annulerOffres(tx: Tx, carteId: string) {
  const relances = Object.entries(DECLENCHEURS).filter(([, d]) => d.marketing || d.relance).map(([k]) => k);
  await tx.envoi.updateMany({ where: { carteId, statut: "PREVU", OR: [{ declencheur: { in: relances } }, { campagneId: { not: null } }, { declencheur: null }] }, data: { statut: "ANNULE" } });
}

/** Toutes les cartes actives, avec les filtres où chacune tombe. `joignable` : le client a accepté les offres. */
export async function clientsNotifiables(ids?: string[]): Promise<ClientNotifiable[]> {
  const [cartes, paliers] = await Promise.all([
    prisma.carte.findMany({ where: { statut: "ACTIVE", ...(ids ? { id: { in: ids } } : {}) }, orderBy: [{ prenom: "asc" }, { nom: "asc" }], select: { id: true, prenom: true, nom: true, numero: true, accordOffres: true, googleAjouteeLe: true, pointsTotal: true, pointsBase: true, dernierAchatLe: true, createdAt: true, _count: { select: { appareils: true, recompenses: { where: { statut: "DISPONIBLE" } } } } } }),
    prisma.palier.findMany({ where: { actif: true } }),
  ]);
  const jours = (d: Date) => (Date.now() - d.getTime()) / JOUR;
  return cartes.map((c) => {
    const manquants = prochainPalier(solde(c), paliers)?.manquants ?? null, cadeaux = c._count.recompenses;
    const dans: Record<Segment, boolean> = { TOUS: true, CADEAU_DISPONIBLE: cadeaux > 0, PROCHES: manquants !== null && manquants < 50, SANS_ACHAT: !c.dernierAchatLe, INACTIFS_60: jours(c.dernierAchatLe ?? c.createdAt) > 60, NOUVEAUX: jours(c.createdAt) < 30 };
    return { id: c.id, nom: `${c.prenom} ${c.nom}`.trim(), numero: c.numero, points: c.pointsTotal, manquants, cadeaux, joignable: c.accordOffres, dansWallet: c._count.appareils > 0 || !!c.googleAjouteeLe, segments: (Object.keys(dans) as Segment[]).filter((s) => dans[s]) };
  });
}

/** Clients sans achat depuis X jours : une seule relance par période sans achat. */
export async function detecterInactifs(maintenant = new Date()) {
  const scenarios = await prisma.scenario.findMany({ where: { declencheur: "INACTIVITE", actif: true } });
  if (!scenarios.length) return 0;
  const limite = new Date(maintenant.getTime() - Math.min(...scenarios.map((s) => s.seuil ?? 60)) * JOUR);
  const cartes = await prisma.carte.findMany({ where: { statut: "ACTIVE", accordOffres: true, OR: [{ dernierAchatLe: { lt: limite } }, { dernierAchatLe: null, createdAt: { lt: limite } }] } });
  let n = 0;
  for (const c of cartes) n += await prisma.$transaction((tx) => programmer(tx, c, "INACTIVITE", `inactif:${c.id}:${(c.dernierAchatLe ?? c.createdAt).toISOString().slice(0, 10)}`));
  return n;
}

/**
 * Envoie les messages dus. Chaque message est réservé avant l'envoi : deux
 * passages simultanés n'envoient jamais deux fois. `forcer` ignore délais et
 * horaires (essais en local).
 */
export async function traiterFile(o: { forcer?: boolean; carteId?: string; limite?: number; maintenant?: Date } = {}) {
  const maintenant = o.maintenant ?? new Date();
  // Envoi interrompu (coupure du serveur) : signalé, jamais renvoyé à l'aveugle.
  await prisma.envoi.updateMany({ where: { statut: "EN_COURS", envoyeLe: { lt: new Date(Date.now() - 15 * MINUTE) } }, data: { statut: "ECHEC", erreur: "Envoi interrompu" } });
  const envois = await prisma.envoi.findMany({
    where: { statut: "PREVU", ...(o.carteId ? { carteId: o.carteId } : {}), ...(o.forcer ? {} : { prevuLe: { lte: maintenant } }) },
    orderBy: { prevuLe: "asc" },
    take: o.limite ?? 200,
  });
  const bilan = { envoyes: 0, echecs: 0, reportes: 0, annules: 0 };
  if (!envois.length) return bilan;
  const paliers = await prisma.palier.findMany({ where: { actif: true } });
  for (const e of envois) {
    const carte = await prisma.carte.findUnique({ where: { id: e.carteId } });
    const offre = estOffre(e), relance = !!e.declencheur && estDeclencheur(e.declencheur) && DECLENCHEURS[e.declencheur].relance;
    // Relu juste avant l'envoi : le client a pu arrêter les offres entre-temps.
    if (!carte || carte.statut !== "ACTIVE" || (offre && !carte.accordOffres) || (relance && carte.arretLe)) {
      await prisma.envoi.updateMany({ where: { id: e.id, statut: "PREVU" }, data: { statut: "ANNULE" } });
      bilan.annules++;
      continue;
    }
    // Relances et rappels différés : de 9 h à 20 h. Un message direct, écrit à un client, part tout de suite.
    const differe = e.prevuLe.getTime() - e.createdAt.getTime() > MINUTE;
    const horaires = !!e.campagneId || (!!e.declencheur && ((estDeclencheur(e.declencheur) && DECLENCHEURS[e.declencheur].marketing) || relance || differe));
    if (horaires && !o.forcer && !heureConvenable(maintenant)) {
      bilan.reportes++;
      continue;
    }
    const pris = await prisma.envoi.updateMany({ where: { id: e.id, statut: "PREVU" }, data: { statut: "EN_COURS", envoyeLe: new Date() } });
    if (!pris.count) continue;
    const points = solde(carte), prochain = prochainPalier(points, paliers);
    const valeurs = { prenom: carte.prenom, points: carte.pointsTotal, prochain: prochain ? prochain.palier.libelle : undefined, manquants: prochain?.manquants };
    const titre = composer(e.titre, valeurs), message = composer(e.message, valeurs);
    // Texte définitif d'abord : l'iPhone relit la carte pendant l'envoi.
    await prisma.$transaction([prisma.envoi.update({ where: { id: e.id }, data: { titre, message } }), prisma.carte.update({ where: { id: carte.id }, data: { majLe: new Date() } })]);
    const r = await diffuser(carte.id, { id: e.id, titre, message, offre, email: !relance || carte.accordOffres });
    await prisma.envoi.update({ where: { id: e.id }, data: { statut: "ENVOYE", envoyeLe: new Date(), canaux: r.canaux.join(","), erreur: r.erreurs.length ? r.erreurs.join(" ; ").slice(0, 300) : null } });
    if (r.erreurs.length) bilan.echecs++;
    bilan.envoyes++;
  }
  return bilan;
}
