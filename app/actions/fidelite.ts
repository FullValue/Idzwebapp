"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { verifierConnexion, verifierDirection } from "@/lib/auth/session";
import { chiffrer } from "@/lib/chiffrement";
import { estDoublon, prisma } from "@/lib/db";
import { envoyerEnsuite, redessinerEnsuite, traiterEnsuite } from "@/lib/fidelite/apres";
import { ajusterPoints, crediterMontant, inscrire, lireCarteScannee, lireProgramme, remettreRecompense, validerCoordonnees, type CarteScannee } from "@/lib/fidelite/cartes";
import { rattacherCommande, releverCommandes } from "@/lib/fidelite/commandes";
import { DECLENCHEURS, estDeclencheur, estIconePalier } from "@/lib/fidelite/domaine";
import { clientsNotifiables, detecterInactifs, traiterFile } from "@/lib/fidelite/messages";
import { heureConvenable } from "@/lib/fidelite/parcours";
import { nombre, pluriel, saisieVersCents } from "@/lib/format";
import { journaliser } from "@/lib/journal";
import { champ, ErreurMetier, executer, type Resultat } from "@/lib/resultat";
import { jetonValide } from "@/lib/shopify/acces";

const rafraichir = () => revalidatePath("/", "layout");
const coordonnees = (fd: FormData) => ({ prenom: champ(fd, "prenom"), nom: champ(fd, "nom"), telephone: champ(fd, "telephone"), email: champ(fd, "email") });

// ---------- Scan (vendeur et direction) ----------

export type Gain = { gagnes: number; total: number; nouveaux: string[] };
const disponibles = (carteId: string) => prisma.recompense.findMany({ where: { carteId, statut: "DISPONIBLE" }, orderBy: { points: "asc" }, select: { id: true, libelle: true } });
async function avecNouveaux(carteId: string, fn: () => Promise<{ gagnes: number; total: number }>): Promise<Gain> {
  const avant = new Set((await disponibles(carteId)).map((r) => r.id)), r = await fn();
  envoyerEnsuite(carteId);
  rafraichir();
  return { ...r, nouveaux: (await disponibles(carteId)).filter((x) => !avant.has(x.id)).map((x) => x.libelle) };
}

export async function lireCarteAction(brut: string): Promise<Resultat<CarteScannee>> {
  return executer(async () => {
    await verifierConnexion();
    return { ok: true, donnees: await lireCarteScannee(String(brut).slice(0, 200)) };
  });
}
export async function ajouterAchatAction(carteId: string, montant: string, cle: string): Promise<Resultat<Gain>> {
  return executer(async () => {
    const u = await verifierConnexion();
    return { ok: true, donnees: await avecNouveaux(carteId, () => crediterMontant(carteId, saisieVersCents(String(montant)), String(cle).slice(0, 80), u)) };
  });
}
export async function rattacherVenteAction(carteId: string, commandeId: string): Promise<Resultat<Gain>> {
  return executer(async () => {
    const u = await verifierConnexion();
    return { ok: true, donnees: await avecNouveaux(carteId, () => rattacherCommande(carteId, commandeId, u)) };
  });
}
/** La vente vient d'être encaissée : on relit la caisse sans attendre le quart d'heure. */
export async function actualiserVentesAction(): Promise<Resultat> {
  return executer(async () => {
    await verifierConnexion();
    const r = await releverCommandes();
    if (r.erreur) throw new ErreurMetier(r.erreur);
    return { ok: true };
  });
}
export async function remettreCadeauAction(id: string, choix: "CADEAU" | "REMISE" = "CADEAU"): Promise<Resultat> {
  return executer(async () => {
    const r = await remettreRecompense(id, await verifierConnexion(), choix === "REMISE" ? "REMISE" : "CADEAU");
    envoyerEnsuite(r.carteId);
    rafraichir();
    return { ok: true, message: choix === "REMISE" ? `Remise de ${r.remise} % utilisée.` : `Cadeau remis : ${r.libelle}.` };
  });
}

// ---------- Cartes (direction) ----------

export async function creerCarteAction(fd: FormData): Promise<Resultat<{ id: string }>> {
  return executer(async () => {
    const u = await verifierDirection();
    const r = await inscrire({ ...coordonnees(fd), accordOffres: fd.get("accord") === "on" }, { source: "BOUTIQUE", auteur: u });
    if (r.statut === "creee") envoyerEnsuite(r.carteId);
    rafraichir();
    return { ok: true, message: r.statut === "creee" ? "Carte créée." : "Ce client a déjà une carte : la voici.", donnees: { id: r.carteId } };
  });
}
export async function modifierCarteAction(id: string, fd: FormData): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    await prisma.carte.update({ where: { id }, data: { ...validerCoordonnees(coordonnees(fd)), majLe: new Date() } }).catch((e) => { throw estDoublon(e) ? new ErreurMetier("Ce téléphone ou cet e-mail est déjà sur une autre carte.") : e; });
    await journaliser({ auteur: u, action: "carte.modification", carteId: id, resume: "Coordonnées modifiées" });
    envoyerEnsuite(id);
    rafraichir();
    return { ok: true, message: "Carte mise à jour." };
  });
}
export async function ajusterPointsAction(id: string, fd: FormData): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    const retirer = champ(fd, "sens") === "retirer", saisie = champ(fd, "points").replace(/\s/g, "");
    const points = /^\d+$/.test(saisie) ? Number(saisie) * (retirer ? -1 : 1) : Number.NaN;
    const g = await avecNouveaux(id, () => ajusterPoints(id, points, champ(fd, "motif"), u, champ(fd, "cle").slice(0, 80) || undefined));
    return { ok: true, message: `${pluriel(Math.abs(g.gagnes), "point")} ${retirer ? "en moins" : "en plus"}. Solde : ${nombre(g.total)}.${g.nouveaux.length ? ` Cadeau débloqué : ${g.nouveaux.join(", ")}.` : ""}` };
  });
}
export async function bloquerCarteAction(id: string, bloquer: boolean): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    await prisma.carte.update({ where: { id }, data: { statut: bloquer ? "BLOQUEE" : "ACTIVE", majLe: new Date() } });
    await journaliser({ auteur: u, action: "carte.statut", carteId: id, resume: bloquer ? "Carte bloquée" : "Carte réactivée" });
    envoyerEnsuite(id);
    rafraichir();
    return { ok: true, message: bloquer ? "Carte bloquée." : "Carte réactivée." };
  });
}
/** Droit à l'effacement : la carte, ses points, ses cadeaux et ses messages disparaissent, traces du journal comprises. */
export async function supprimerCarteAction(id: string): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    await prisma.$transaction(async (tx) => {
      await tx.journal.deleteMany({ where: { carteId: id } });
      await tx.carte.delete({ where: { id } });
      await journaliser({ auteur: u, action: "carte.suppression", resume: "Une carte et son historique supprimés" }, tx);
    });
    rafraichir();
    return { ok: true, message: "Carte supprimée." };
  });
}

// ---------- Points et cadeaux ----------

export async function reglagesAction(fd: FormData): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    await lireProgramme();
    const pointsParEuro = Number(champ(fd, "pointsParEuro")), bonusBienvenue = Number(champ(fd, "bonusBienvenue") || "0");
    const banniereTitre = champ(fd, "banniereTitre"), banniereTexte = champ(fd, "banniereTexte"), lienSnapchat = champ(fd, "lienSnapchat");
    const champs: Record<string, string> = {};
    if (!Number.isInteger(pointsParEuro) || pointsParEuro < 1 || pointsParEuro > 100) champs.pointsParEuro = "Un nombre entier, de 1 à 100.";
    if (!Number.isInteger(bonusBienvenue) || bonusBienvenue < 0 || bonusBienvenue > 1000) champs.bonusBienvenue = "Un nombre entier, de 0 à 1 000.";
    if (!banniereTitre || banniereTitre.length > 40) champs.banniereTitre = "De 1 à 40 caractères.";
    if (!banniereTexte || banniereTexte.length > 80) champs.banniereTexte = "De 1 à 80 caractères.";
    if (lienSnapchat && !/^https:\/\/(www\.)?snapchat\.com\/(add|t)\/[\w.-]+\/?$/.test(lienSnapchat)) champs.lienSnapchat = "Exemple : https://www.snapchat.com/add/idz-fragrances";
    if (Object.keys(champs).length) throw new ErreurMetier("Certains réglages sont à corriger.", champs);
    const data = { pointsParEuro, bonusBienvenue, banniereTitre, banniereTexte, lienSnapchat: lienSnapchat || null, venteBoutique: champ(fd, "venteBoutique") === "POS" ? "POS" : "MONTANT", actif: fd.get("actif") === "on" };
    await prisma.programme.update({ where: { id: "idz" }, data });
    await journaliser({ auteur: u, action: "reglages", resume: "Réglages modifiés", details: data });
    rafraichir();
    return { ok: true, message: "Réglages enregistrés. Le site les reprend aussitôt." };
  });
}
export async function palierAction(id: string | null, fd: FormData): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection(), p = await lireProgramme();
    const points = Number(champ(fd, "points")), libelle = champ(fd, "libelle"), description = champ(fd, "description"), icone = champ(fd, "icone");
    const champs: Record<string, string> = {};
    if (!Number.isInteger(points) || points < 1 || points > 100_000) champs.points = "Un nombre entier, ex. 250.";
    else if (p.paliers.some((x) => x.points === points && x.id !== id)) champs.points = "Un autre cadeau a déjà ce nombre de points.";
    if (libelle.length < 2 || libelle.length > 60) champs.libelle = "De 2 à 60 caractères.";
    if (description.length > 140) champs.description = "140 caractères au plus.";
    const entier = (nom: string, max: number, quoi: string) => { const v = champ(fd, nom); if (!v) return null; const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > max) champs[nom] = quoi; return n; };
    const remise = entier("remise", 90, "De 1 à 90 %, ou vide."), remiseDes = entier("remiseDes", 100_000, "Un montant en euros, ou vide.");
    if (Object.keys(champs).length) throw new ErreurMetier("Ce cadeau est à corriger.", champs);
    const data = { points, libelle, description: description || null, icone: estIconePalier(icone) ? icone : "CADEAU", remise, remiseDes: remise ? remiseDes : null };
    if (id) await prisma.palier.update({ where: { id }, data });
    else await prisma.palier.create({ data });
    await journaliser({ auteur: u, action: "palier", resume: `Cadeau à ${points} points : ${libelle}` });
    redessinerEnsuite();
    rafraichir();
    return { ok: true, message: "Cadeau enregistré. Le site et les cartes suivent." };
  });
}
export async function retirerPalierAction(id: string): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    if ((await lireProgramme()).paliers.length <= 1) throw new ErreurMetier("Garde au moins un cadeau.");
    const x = await prisma.palier.update({ where: { id }, data: { actif: false } });
    await journaliser({ auteur: u, action: "palier", resume: `Cadeau retiré : ${x.libelle}` });
    redessinerEnsuite();
    rafraichir();
    return { ok: true, message: "Cadeau retiré. Ceux déjà gagnés restent acquis." };
  });
}
export async function relierShopifyAction(fd: FormData): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    const domaine = champ(fd, "domaine").toLowerCase().replace(/^https:\/\//, "").replace(/\/.*$/, ""), clientId = champ(fd, "clientId"), secret = champ(fd, "secret");
    const champs: Record<string, string> = {};
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domaine)) champs.domaine = "Exemple : ma-boutique.myshopify.com";
    if (!/^[\w-]{10,100}$/.test(clientId)) champs.clientId = "Copie l'identifiant client de l'app.";
    if (secret.length < 10 || secret.length > 200) champs.secret = "Copie le secret de l'app.";
    if (Object.keys(champs).length) throw new ErreurMetier("Certains champs sont à corriger.", champs);
    const essai = { id: "idz", domaine, clientId, secretChiffre: chiffrer(secret), jetonChiffre: null as string | null, jetonExpireLe: null as Date | null };
    // Le jeton est demandé avant d'enregistrer : de mauvais identifiants ne remplacent jamais les bons.
    await jetonValide(essai, { fetch: (...a) => fetch(...a), maintenant: () => new Date(), enregistrer: async (_, d) => void Object.assign(essai, d) }).catch((e) => { throw new ErreurMetier(e instanceof Error ? e.message : "Connexion refusée."); });
    await prisma.boutique.upsert({ where: { id: "idz" }, create: essai, update: essai });
    await journaliser({ auteur: u, action: "shopify", resume: `Boutique ${domaine} reliée` });
    const r = await releverCommandes();
    rafraichir();
    if (r.erreur) throw new ErreurMetier(`Boutique reliée, mais les commandes ne se lisent pas : ${r.erreur}`);
    return { ok: true, message: `Boutique reliée. ${pluriel(r.lues, "commande lue", "commandes lues")}.` };
  });
}

// ---------- Notifications ----------

const texte = { titre: z.string().trim().min(1).max(60), message: z.string().trim().min(1).max(240) };
const LONGUEURS = "Écris un titre (60 caractères au plus) et un message (240 au plus).";
const schemaScenario = z.object({
  nom: z.string().trim().min(2).max(60), declencheur: z.string().refine(estDeclencheur), seuil: z.number().int().min(1).max(10_000).nullable(),
  etapes: z.array(z.object({ delaiMinutes: z.number().int().min(0).max(365 * 1440), ...texte })).min(1).max(8),
});

export async function scenarioAction(id: string | null, donnees: unknown): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection(), lu = schemaScenario.safeParse(donnees);
    if (!lu.success) throw new ErreurMetier("Complète le nom, puis le titre et le texte de chaque message (240 caractères au plus).");
    const { etapes, nom, declencheur, seuil } = lu.data, d = DECLENCHEURS[declencheur as keyof typeof DECLENCHEURS];
    const data = { nom, declencheur, seuil: d.seuil ? (seuil ?? d.seuil.defaut) : null };
    const lignes = [...etapes].sort((a, b) => a.delaiMinutes - b.delaiMinutes).map((e, ordre) => ({ ...e, ordre }));
    await prisma.$transaction(async (tx) => {
      if (id) {
        await tx.scenario.update({ where: { id }, data });
        await tx.etapeScenario.deleteMany({ where: { scenarioId: id } });
        await tx.etapeScenario.createMany({ data: lignes.map((e) => ({ ...e, scenarioId: id })) });
      } else await tx.scenario.create({ data: { ...data, etapes: { create: lignes } } });
      await journaliser({ auteur: u, action: "scenario", resume: `Scénario « ${nom} » enregistré` }, tx);
    });
    rafraichir();
    return { ok: true, message: "Enregistré. Il s'applique aux prochains événements." };
  });
}
const annulerScenario = (scenarioId: string) => prisma.envoi.updateMany({ where: { scenarioId, statut: "PREVU" }, data: { statut: "ANNULE" } });
export async function activerScenarioAction(id: string, actif: boolean): Promise<Resultat> {
  return executer(async () => {
    await verifierDirection();
    await prisma.scenario.update({ where: { id }, data: { actif } });
    if (!actif) await annulerScenario(id);
    rafraichir();
    return { ok: true, message: actif ? "Scénario activé." : "En pause : ses messages en attente sont annulés." };
  });
}
export async function supprimerScenarioAction(id: string): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection();
    await annulerScenario(id);
    const s = await prisma.scenario.delete({ where: { id } });
    await journaliser({ auteur: u, action: "scenario", resume: `Scénario « ${s.nom} » supprimé` });
    rafraichir();
    return { ok: true, message: "Scénario supprimé." };
  });
}
/** `cible` : le nom du filtre, gardé avec l'envoi. Seuls les clients choisis, actifs et d'accord reçoivent le message. */
export async function campagneAction(d: { ids: string[]; cible: string; titre: string; message: string; cle: string }): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection(), lu = z.object({ ...texte, cle: z.string().min(8).max(80), cible: z.string().trim().max(80), ids: z.array(z.string().max(40)).max(20_000) }).safeParse(d);
    if (!lu.success) throw new ErreurMetier(LONGUEURS);
    const { titre, message, cle, cible } = lu.data, ids = [...new Set(lu.data.ids)];
    if (!ids.length) throw new ErreurMetier("Choisis au moins un client.");
    const cibles = (await clientsNotifiables(ids)).filter((x) => x.joignable);
    if (!cibles.length) throw new ErreurMetier("Aucun de ces clients n'a accepté les offres.");
    const segment = cibles.length === 1 ? cibles[0].nom : cible || "Clients choisis";
    await prisma.$transaction(async (tx) => {
      // `cle` : une par campagne écrite, un double clic ne l'envoie pas deux fois.
      const c = await tx.campagne.create({ data: { id: cle, titre, message, segment, total: cibles.length, auteurNom: u.nom } });
      await tx.envoi.createMany({ data: cibles.map((x) => ({ carteId: x.id, campagneId: c.id, titre, message, prevuLe: new Date(), cleUnique: `campagne:${c.id}:${x.id}` })) });
      await journaliser({ auteur: u, action: "campagne", resume: `« ${titre} » vers ${pluriel(cibles.length, "client")}` }, tx);
    }).catch((e) => { throw estDoublon(e) ? new ErreurMetier("Cette notification est déjà partie.") : e; });
    traiterEnsuite();
    rafraichir();
    const quand = heureConvenable(new Date()) ? "lancée" : "prête : elle partira à 9 h,";
    return { ok: true, message: `Notification ${quand} vers ${pluriel(cibles.length, "client")}.` };
  });
}
export async function messageDirectAction(carteId: string, fd: FormData): Promise<Resultat> {
  return executer(async () => {
    const u = await verifierDirection(), lu = z.object(texte).safeParse({ titre: champ(fd, "titre"), message: champ(fd, "message") });
    if (!lu.success) throw new ErreurMetier(LONGUEURS);
    const c = await prisma.carte.findUnique({ where: { id: carteId } });
    if (!c || c.statut !== "ACTIVE") throw new ErreurMetier("Cette carte est bloquée ou n'existe plus.");
    if (!c.accordOffres) throw new ErreurMetier("Ce client ne reçoit pas les offres.");
    const cleUnique = `direct:${carteId}:${champ(fd, "cle").slice(0, 80) || randomBytes(12).toString("hex")}`;
    await prisma.envoi.create({ data: { carteId, ...lu.data, prevuLe: new Date(), cleUnique } }).catch((e) => { throw estDoublon(e) ? new ErreurMetier("Ce message est déjà parti.") : e; });
    await journaliser({ auteur: u, action: "message", carteId, resume: `Message envoyé (${c.numero})` });
    await traiterFile({ carteId });
    rafraichir();
    return { ok: true, message: "Message envoyé." };
  });
}
export async function annulerEnvoiAction(id: string): Promise<Resultat> {
  return executer(async () => {
    await verifierDirection();
    const r = await prisma.envoi.updateMany({ where: { id, statut: "PREVU" }, data: { statut: "ANNULE" } });
    rafraichir();
    if (!r.count) throw new ErreurMetier("Ce message est déjà parti.");
    return { ok: true, message: "Message annulé." };
  });
}
/** Essais en local : envoie toute la file sans attendre les délais ni 9 h. Fermé en ligne. */
export async function forcerFileAction(): Promise<Resultat> {
  return executer(async () => {
    await verifierDirection();
    if (process.env.NODE_ENV === "production") throw new ErreurMetier("Réservé aux essais en local.");
    await detecterInactifs();
    const b = await traiterFile({ forcer: true });
    rafraichir();
    return { ok: true, message: b.envoyes ? `${pluriel(b.envoyes, "message envoyé", "messages envoyés")}.` : "Rien à envoyer." };
  });
}
