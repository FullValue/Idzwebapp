import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { lireProgramme } from "./fidelite/cartes";
import { etatReleve, releveFiable } from "./fidelite/commandes";
import { configApple, configEmail, configGoogle } from "./fidelite/config";
import { clientsNotifiables } from "./fidelite/messages";
import { prochainPalier, solde } from "./fidelite/parcours";

export const FILTRES = { toutes: "Toutes", cadeau: "Cadeau à remettre", wallet: "Dans un Wallet", sans: "Sans point", bloquees: "Bloquées" } as const;
export type Filtre = keyof typeof FILTRES;
export const LIMITE_LISTE = 100;

function recherche(q: string): Prisma.CarteWhereInput {
  const chiffres = q.replace(/\D/g, "").replace(/^(0033|33|0)/, "");
  const mots = q.trim().split(/\s+/).slice(0, 5);
  const contient = (m: string) => ({ contains: m, mode: "insensitive" as const });
  return { OR: [{ AND: mots.map((m) => ({ OR: [{ prenom: contient(m) }, { nom: contient(m) }, { email: contient(m) }, { numero: contient(m) }] })) }, ...(chiffres.length >= 3 && /^[\d\s.+()-]+$/.test(q.trim()) ? [{ telephone: { contains: chiffres } }] : [])] };
}

export async function tableau(q: string, filtre: Filtre) {
  const programme = await lireProgramme();
  const il30 = new Date(Date.now() - 30 * 86_400_000);
  const filtres: Record<Filtre, Prisma.CarteWhereInput> = {
    toutes: {}, cadeau: { recompenses: { some: { statut: "DISPONIBLE" } } }, wallet: { OR: [{ appareils: { some: {} } }, { googleAjouteeLe: { not: null } }] },
    sans: { pointsTotal: 0 }, bloquees: { statut: "BLOQUEE" },
  };
  const where: Prisma.CarteWhereInput = { AND: [filtres[filtre], q.trim() ? recherche(q) : {}] };
  const [cartes, trouvees, total, nouvelles, gagnes, aRemettre, remis] = await Promise.all([
    prisma.carte.findMany({ where, include: { recompenses: { where: { statut: "DISPONIBLE" }, select: { libelle: true } } }, orderBy: { createdAt: "desc" }, take: LIMITE_LISTE }),
    prisma.carte.count({ where }),
    prisma.carte.count(),
    prisma.carte.count({ where: { createdAt: { gte: il30 } } }),
    prisma.mouvementPoints.aggregate({ where: { createdAt: { gte: il30 }, points: { gt: 0 }, NOT: { cleUnique: { startsWith: "reunion:" } } }, _sum: { points: true } }),
    prisma.recompense.count({ where: { statut: "DISPONIBLE", carte: { statut: "ACTIVE" } } }),
    prisma.recompense.count({ where: { statut: "REMISE" } }),
  ]);
  return {
    total, nouvelles, trouvees, points30: gagnes._sum.points ?? 0, aRemettre, remis,
    lignes: cartes.map((c) => { const points = solde(c); return { id: c.id, numero: c.numero, nom: `${c.prenom} ${c.nom}`, telephone: c.telephone, points: c.pointsTotal, tour: c.tour, active: c.statut === "ACTIVE", cadeaux: c.recompenses.map((r) => r.libelle), prochain: prochainPalier(points, programme.paliers) }; }),
  };
}

export async function detailCarte(id: string) {
  const c = await prisma.carte.findUnique({
    where: { id },
    include: { recompenses: { orderBy: { debloqueeLe: "desc" } }, _count: { select: { appareils: true } }, mouvements: { orderBy: { createdAt: "desc" }, take: 50 }, envois: { orderBy: { prevuLe: "desc" }, take: 30 } },
  });
  if (!c) return null;
  const { paliers } = await lireProgramme(), points = solde(c);
  return { ...c, points, paliers, prochain: prochainPalier(points, paliers) };
}

export async function tableauNotifications() {
  await lireProgramme();
  const qui = { carte: { select: { id: true, prenom: true, nom: true } } };
  const [scenarios, campagnes, prevus, passes, parScenario, parCampagne] = await Promise.all([
    prisma.scenario.findMany({ include: { etapes: { orderBy: { ordre: "asc" } } }, orderBy: { createdAt: "asc" } }),
    prisma.campagne.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.envoi.findMany({ where: { statut: "PREVU" }, include: qui, orderBy: { prevuLe: "asc" }, take: 30 }),
    prisma.envoi.findMany({ where: { statut: { not: "PREVU" } }, include: qui, orderBy: { createdAt: "desc" }, take: 40 }),
    prisma.envoi.groupBy({ by: ["scenarioId"], where: { statut: "ENVOYE", scenarioId: { not: null } }, _count: { _all: true } }),
    prisma.envoi.groupBy({ by: ["campagneId", "statut"], where: { campagneId: { not: null } }, _count: { _all: true } }),
  ]);
  const envoyes = (id: string) => parScenario.find((x) => x.scenarioId === id)?._count._all ?? 0;
  const partis = (id: string) => parCampagne.find((x) => x.campagneId === id && x.statut === "ENVOYE")?._count._all ?? 0;
  return { clients: await clientsNotifiables(), scenarios: scenarios.map((s) => ({ ...s, envoyes: envoyes(s.id) })), campagnes: campagnes.map((c) => ({ ...c, envoyes: partis(c.id) })), prevus, passes };
}

export async function raccordements() {
  const [boutique, releve] = await Promise.all([prisma.boutique.findUnique({ where: { id: "idz" }, select: { domaine: true, clientId: true } }), etatReleve()]);
  return { apple: !!configApple(), google: !!configGoogle(), email: !!configEmail(), boutique, releve, fiable: releveFiable(releve) };
}
