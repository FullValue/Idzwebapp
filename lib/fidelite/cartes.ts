import { randomBytes } from "node:crypto";
import { estDoublon, prisma, type Tx } from "@/lib/db";
import { journaliser } from "@/lib/journal";
import { TEXTE_ACCORD } from "@/lib/marque";
import { ErreurMetier } from "@/lib/resultat";
import { fauteEmail, telephoneCoherent } from "./contact";
import { DECLENCHEURS, PALIERS_DEFAUT, PROGRAMME_DEFAUT, SCENARIOS_DEFAUT } from "./domaine";
import { annulerPrevus, programmer } from "./messages";
import { avancer, lireNumero, numeroDepuisOctets, pointsEnCours, pointsPourMontant, positionDe, prochainPalier, remiseAuChoix, solde, trier } from "./parcours";

export type Auteur = { nom: string } | null;

/** Programme, créé avec les cadeaux et scénarios proposés à la première lecture. */
export async function lireProgramme() {
  const lire = async () => {
    const [p, paliers] = await Promise.all([prisma.programme.findUnique({ where: { id: "idz" } }), prisma.palier.findMany({ where: { actif: true }, orderBy: { points: "asc" } })]);
    return p && { ...p, paliers };
  };
  const connu = await lire();
  if (connu) return connu;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.programme.create({ data: { id: "idz", ...PROGRAMME_DEFAUT } });
      await tx.palier.createMany({ data: PALIERS_DEFAUT });
      for (const s of SCENARIOS_DEFAUT)
        await tx.scenario.create({ data: { nom: s.nom, declencheur: s.declencheur, seuil: s.seuil ?? DECLENCHEURS[s.declencheur].seuil?.defaut ?? null, etapes: { create: s.etapes.map((e, ordre) => ({ ...e, ordre })) } } });
    });
  } catch (e) {
    // Deux premières visites au même instant : l'autre a créé le programme.
    if (!estDoublon(e)) throw e;
  }
  return (await lire())!;
}

export type Coordonnees = { prenom: string; nom: string; telephone: string; email: string };

export function validerCoordonnees(s: Coordonnees): Coordonnees {
  const propre = (v: string) => v.trim().replace(/\s+/g, " ");
  const prenom = propre(s.prenom), nom = propre(s.nom), email = s.email.trim().toLowerCase(), telephone = telephoneCoherent(s.telephone), faute = fauteEmail(email);
  const champs: Record<string, string> = {};
  const nomValide = (v: string) => v.length >= 1 && v.length <= 60 && /\p{L}/u.test(v) && !/[<>{}[\]\\/@:]/.test(v);
  if (!nomValide(prenom)) champs.prenom = "Indiquez un prénom.";
  if (!nomValide(nom)) champs.nom = "Indiquez un nom.";
  if (!telephone) champs.telephone = "Vérifiez ce numéro. Exemple : 06 12 34 56 78.";
  if (faute) champs.email = faute;
  if (Object.keys(champs).length) throw new ErreurMetier("Certains champs sont à corriger.", champs);
  return { prenom, nom, email, telephone: telephone! };
}

/** Crée la carte. Un téléphone ou un e-mail déjà inscrit renvoie « existe » : à l'appelant de ne rien montrer. */
export async function inscrire(saisie: Coordonnees & { accordOffres: boolean }, o: { source?: "SITE" | "BOUTIQUE"; auteur?: Auteur } = {}): Promise<{ statut: "creee" | "existe"; carteId: string; jeton: string }> {
  const s = validerCoordonnees(saisie);
  const source = o.source ?? "SITE";
  const programme = await lireProgramme();
  if (!programme.actif) throw new ErreurMetier("Le programme de fidélité est fermé pour le moment.");
  const deja = async () => {
    const c = await prisma.carte.findFirst({ where: { OR: [{ telephone: s.telephone }, { email: s.email }] }, orderBy: { createdAt: "asc" } });
    return c && { statut: "existe" as const, carteId: c.id, jeton: c.jeton };
  };
  const existante = await deja();
  if (existante) return existante;
  try {
    return await prisma.$transaction(async (tx) => {
      const accord = saisie.accordOffres ? { accordOffres: true, accordLe: new Date(), accordOrigine: source, accordTexte: TEXTE_ACCORD } : {};
      const c = await tx.carte.create({ data: { ...s, ...accord, source, numero: numeroDepuisOctets(randomBytes(8)), jeton: randomBytes(24).toString("base64url") } });
      if (programme.bonusBienvenue > 0) await crediter(tx, c.id, programme.bonusBienvenue, { type: "BIENVENUE", libelle: "Points de bienvenue", cleUnique: `bienvenue:${c.id}`, auteur: o.auteur });
      await programmer(tx, c, "INSCRIPTION", `inscription:${c.id}`);
      await journaliser({ auteur: o.auteur, action: "carte.creation", carteId: c.id, resume: `Carte ${c.numero} créée (${source === "SITE" ? "site" : "boutique"})` }, tx);
      return { statut: "creee" as const, carteId: c.id, jeton: c.jeton };
    });
  } catch (e) {
    const c = estDoublon(e) ? await deja() : null;
    if (c) return c;
    throw e;
  }
}

/**
 * Ajoute ou retire des points, débloque ou retire les cadeaux et met les
 * messages en file. Sans effet si `cleUnique` est déjà passée. Un cadeau déjà
 * remis n'est jamais repris.
 */
export async function crediter(tx: Tx, carteId: string, points: number, m: { type: string; libelle: string; cleUnique: string; auteur?: Auteur }) {
  // Écriture d'abord : la carte est verrouillée jusqu'à la fin de la transaction.
  const c = await tx.carte.update({ where: { id: carteId }, data: { majLe: new Date() } });
  if (points === 0 || (await tx.mouvementPoints.findUnique({ where: { cleUnique: m.cleUnique }, select: { id: true } }))) return null;
  const paliers = await tx.palier.findMany({ where: { actif: true } });
  const r = avancer(positionDe(c), points, paliers);
  const gagnes = r.total - c.pointsTotal;
  await tx.mouvementPoints.create({ data: { carteId, type: m.type, points: gagnes, libelle: m.libelle, cleUnique: m.cleUnique, auteurNom: m.auteur?.nom ?? null } });
  await tx.carte.update({ where: { id: carteId }, data: { pointsTotal: r.total, pointsBase: r.base, tour: r.tour, ...(m.type === "ACHAT" && points > 0 ? { dernierAchatLe: new Date() } : {}) } });
  const enCours = pointsEnCours(r);

  if (points > 0) {
    if (m.type === "ACHAT") {
      await annulerPrevus(tx, carteId, ["PANIER_SITE", "INACTIVITE", "PROCHE_PALIER", "ENTRE_PALIERS"]);
      await programmer(tx, c, "ACHAT", `achat:${m.cleUnique}`, { gagnes: points });
    }
    const connues = await tx.recompense.findMany({ where: { carteId } }), debloques: { id: string; libelle: string; remise: string | null }[] = [];
    for (const { palier: p, tour } of r.acquis) {
      const e = connues.find((x) => x.palierId === p.id && x.tour === tour);
      if (e && e.statut !== "RETIREE") continue;
      const { remise = null, remiseDes = null } = paliers.find((x) => x.id === p.id) ?? {}, cadeau = { libelle: p.libelle, icone: p.icone, points: p.points, remise, remiseDes };
      const rec = e
        ? await tx.recompense.update({ where: { id: e.id }, data: { ...cadeau, statut: "DISPONIBLE", debloqueeLe: new Date() } })
        : await tx.recompense.create({ data: { ...cadeau, carteId, palierId: p.id, tour } });
      debloques.push({ id: rec.id, libelle: p.libelle, remise: remiseAuChoix({ remise, remiseDes }) });
    }
    // Un seul message, même pour plusieurs cadeaux : pas de rafale sur l'écran du client.
    if (debloques.length) await programmer(tx, c, "PALIER_ATTEINT", `palier:${debloques[0].id}:${m.cleUnique}`, { cadeau: debloques.length > 3 ? `${debloques.length} cadeaux` : debloques.map((d) => d.libelle).join(", "), remise: (debloques.length === 1 && debloques[0].remise) || undefined });
    const suivant = prochainPalier(enCours, paliers);
    const proche = suivant && await programmer(tx, c, "PROCHE_PALIER", `proche:${carteId}:${suivant.palier.id}:${r.tour}`, { manquants: suivant.manquants });
    // Entre deux cadeaux : un seul rappel, repoussé à chaque achat, et pas en plus de « bientôt un cadeau ».
    if (suivant && !proche && m.type === "ACHAT") await programmer(tx, c, "ENTRE_PALIERS", `entre:${m.cleUnique}`, { manquants: suivant.manquants });
  } else {
    await tx.recompense.updateMany({ where: { carteId, statut: "DISPONIBLE", OR: [{ tour: { gt: r.tour } }, { tour: r.tour, points: { gt: enCours } }] }, data: { statut: "RETIREE" } });
    if (!(await tx.recompense.count({ where: { carteId, statut: "DISPONIBLE" } }))) await annulerPrevus(tx, carteId, ["PALIER_ATTEINT"]);
  }
  return { points: enCours, total: r.total, gagnes };
}

/** Verrouille la carte et vérifie qu'elle est active. */
export async function carteActive(tx: Tx, id: string) {
  const c = (await tx.carte.updateMany({ where: { id }, data: { majLe: new Date() } })).count ? await tx.carte.findUnique({ where: { id } }) : null;
  if (!c) throw new ErreurMetier("Carte introuvable.");
  if (c.statut !== "ACTIVE") throw new ErreurMetier("Cette carte est bloquée.");
  return c;
}

/** Carte lue par le vendeur. En mode caisse Shopify : avec les ventes récentes qui n'ont pas encore donné de points. */
export async function lireCarteScannee(brut: string) {
  const numero = lireNumero(brut);
  if (!numero) throw new ErreurMetier("Ce QR code n'est pas une carte IDZ.");
  const c = await prisma.carte.findUnique({ where: { numero }, include: { recompenses: { where: { statut: "DISPONIBLE" }, orderBy: { points: "asc" } } } });
  if (!c) throw new ErreurMetier("Carte introuvable.");
  if (c.statut !== "ACTIVE") throw new ErreurMetier("Cette carte est bloquée.");
  const p = await lireProgramme();
  const ventes = p.venteBoutique === "POS"
    ? await prisma.commande.findMany({ where: { carteId: null, payee: true, annulee: false, articlesCents: { gt: 0 }, creeLe: { gte: new Date(Date.now() - 2 * 86_400_000) } }, orderBy: { creeLe: "desc" }, take: 8 })
    : [];
  return {
    id: c.id, numero: c.numero, prenom: c.prenom, nom: c.nom, points: solde(c), total: c.pointsTotal, tour: c.tour,
    pointsParEuro: p.pointsParEuro, mode: p.venteBoutique === "POS" ? ("POS" as const) : ("MONTANT" as const),
    paliers: trier(p.paliers).map((x) => ({ id: x.id, points: x.points, libelle: x.libelle, icone: x.icone })),
    recompenses: c.recompenses.map((r) => ({ id: r.id, libelle: r.libelle, icone: r.icone, remise: r.remise, remiseDes: r.remiseDes })),
    ventes: ventes.map((v) => ({ id: v.id, nom: v.nom, source: v.source, montantCents: Math.max(0, Math.min(v.articlesCents, v.encaisseCents)), le: v.creeLe.toISOString() })),
  };
}
export type CarteScannee = Awaited<ReturnType<typeof lireCarteScannee>>;

/** Achat saisi au scan. `cle` : une par passage, un double clic ne compte qu'une fois. */
export async function crediterMontant(carteId: string, montantCents: number | null, cle: string, auteur: NonNullable<Auteur>) {
  if (montantCents === null || montantCents <= 0) throw new ErreurMetier("Montant invalide. Exemple : 45,90.");
  if (montantCents > 500_000) throw new ErreurMetier("5 000 € au maximum par achat.");
  if (cle.length < 8) throw new ErreurMetier("Rescanne la carte puis réessaie.");
  return prisma.$transaction(async (tx) => {
    const c = await carteActive(tx, carteId);
    const p = await tx.programme.findUniqueOrThrow({ where: { id: "idz" } });
    if (!p.actif) throw new ErreurMetier("Le programme de fidélité est en pause.");
    if (p.venteBoutique === "POS") throw new ErreurMetier("Les ventes viennent de la caisse Shopify : choisis la vente au lieu de taper un montant.");
    const points = pointsPourMontant(montantCents, p.pointsParEuro);
    if (points === 0) throw new ErreurMetier("Ce montant ne donne aucun point.");
    const r = await crediter(tx, carteId, points, { type: "ACHAT", libelle: `Achat de ${(montantCents / 100).toFixed(2).replace(".", ",")} €`, cleUnique: `montant:${carteId}:${cle}`, auteur });
    if (!r) throw new ErreurMetier("Ces points ont déjà été ajoutés.");
    await journaliser({ auteur, action: "points.achat", carteId, resume: `${points} points ajoutés à ${c.numero}`, details: { montantCents } }, tx);
    return r;
  });
}

/** Un cadeau se remet une seule fois, même si deux personnes cliquent en même temps. `choix` : le cadeau lui-même, ou la remise proposée à la place. */
export async function remettreRecompense(id: string, auteur: NonNullable<Auteur>, choix: "CADEAU" | "REMISE" = "CADEAU") {
  return prisma.$transaction(async (tx) => {
    const r = await tx.recompense.findUnique({ where: { id } });
    if (!r) throw new ErreurMetier("Cadeau introuvable.");
    if (choix === "REMISE" && !r.remise) throw new ErreurMetier("Ce cadeau n'a pas de remise au choix.");
    const donne = choix === "REMISE" ? `remise de ${r.remise} %` : r.libelle;
    const c = await carteActive(tx, r.carteId);
    const pris = await tx.recompense.updateMany({ where: { id, statut: "DISPONIBLE" }, data: { statut: "REMISE", choix, remiseLe: new Date(), remisePar: auteur.nom } });
    if (!pris.count) throw new ErreurMetier("Ce cadeau a déjà été remis ou retiré.");
    if (!(await tx.recompense.count({ where: { carteId: r.carteId, statut: "DISPONIBLE" } }))) await annulerPrevus(tx, r.carteId, ["PALIER_ATTEINT"]);
    await programmer(tx, c, "RECOMPENSE_REMISE", `remise:${r.id}`, { cadeau: donne });
    await journaliser({ auteur, action: "cadeau.remise", carteId: r.carteId, resume: `Cadeau remis : ${donne} (${c.numero})` }, tx);
    return { carteId: r.carteId, libelle: r.libelle, remise: r.remise };
  });
}

/** Points à la main. `cle` : une par formulaire ouvert, contre le double clic. */
export async function ajusterPoints(carteId: string, points: number, motif: string, auteur: NonNullable<Auteur>, cle = randomBytes(12).toString("hex")) {
  if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 10_000) throw new ErreurMetier("Nombre de points invalide.", { points: "Un nombre entier, de 1 à 10 000." });
  return prisma.$transaction(async (tx) => {
    const c = await carteActive(tx, carteId);
    const r = await crediter(tx, carteId, points, { type: "AJUSTEMENT", libelle: (motif.trim() || (points > 0 ? "Points offerts" : "Points retirés")).slice(0, 120), cleUnique: `ajustement:${carteId}:${cle}`, auteur });
    if (!r) throw new ErreurMetier("Ces points ont déjà été comptés.");
    await journaliser({ auteur, action: "points.ajustement", carteId, resume: `${points > 0 ? "+" : ""}${points} points sur ${c.numero}` }, tx);
    return r;
  });
}

/** Article mis au panier par un client reconnu : une relance par jour au plus. */
export async function panierRempli(jeton: string) {
  const c = await prisma.carte.findUnique({ where: { jeton } });
  if (!c || c.statut !== "ACTIVE") return false;
  await prisma.$transaction((tx) => programmer(tx, c, "PANIER_SITE", `panier:${c.id}:${new Date().toISOString().slice(0, 10)}`));
  return true;
}
