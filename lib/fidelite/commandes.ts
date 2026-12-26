import { prisma, type Tx } from "@/lib/db";
import { journaliser } from "@/lib/journal";
import { MARQUE } from "@/lib/marque";
import { ErreurMetier } from "@/lib/resultat";
import { ErreurShopify, requeteShopify } from "@/lib/shopify/client";
import type { BoutiqueAcces } from "@/lib/shopify/acces";
import { informerCarte } from "./apres";
import { carteActive, crediter, lireProgramme, type Auteur } from "./cartes";
import { lireNumero, normaliserTelephone, pointsPourMontant } from "./parcours";

/**
 * Points des commandes Shopify, site et caisse. Ils suivent le montant payé :
 * remboursée, modifiée ou annulée, une commande rend ses points. Seul l'écart
 * est appliqué, la relire ne change donc rien.
 */
export type CommandeLue = {
  id: string;
  nom: string;
  source: "SITE" | "POS";
  creeLe: Date;
  majLe: Date;
  /** Paiement encaissé, y compris remboursé ensuite. */
  payee: boolean;
  annulee: boolean;
  /** Articles, remises déduites, sans la livraison ni ce qui a été rendu. */
  articlesCents: number;
  /** Encaissé moins remboursé, livraison comprise. */
  encaisseCents: number;
  numeroCarte?: string | null;
  email?: string | null;
  telephone?: string | null;
};

const PAYEE = new Set(["PAID", "PARTIALLY_REFUNDED", "REFUNDED"]);
const cents = (v: unknown) => Math.round(Number(v ?? 0) * 100) || 0;

/** Montant qui donne des points : jamais la livraison, jamais ce qui a été remboursé. */
export const montantFidelite = (c: Pick<CommandeLue, "payee" | "annulee" | "articlesCents" | "encaisseCents">) =>
  c.payee && !c.annulee ? Math.max(0, Math.min(c.articlesCents, c.encaisseCents)) : 0;

/** Numéro de carte joint au panier, sinon e-mail, sinon téléphone. */
async function trouverCarte(tx: Tx, c: CommandeLue): Promise<string | null> {
  const numero = c.numeroCarte ? lireNumero(c.numeroCarte) : null;
  if (numero) {
    const carte = await tx.carte.findUnique({ where: { numero } });
    if (carte) return carte.id;
  }
  const telephone = normaliserTelephone(c.telephone);
  for (const where of [c.email && { email: c.email.trim().toLowerCase() }, telephone && { telephone }]) {
    const carte = where && (await tx.carte.findFirst({ where }));
    // Reconnue par ses coordonnées : seulement pour les achats faits depuis qu'elle existe.
    if (carte) return c.creeLe >= carte.createdAt ? carte.id : null;
  }
  return null;
}

/** Applique l'écart entre les points voulus et les points déjà donnés. La commande est verrouillée par l'appelant. */
async function appliquerEcart(tx: Tx, id: string, carteId: string, auteur: Auteur = null) {
  const c = await tx.commande.findUniqueOrThrow({ where: { id } });
  const [programme, carte] = await Promise.all([tx.programme.findUniqueOrThrow({ where: { id: "idz" } }), tx.carte.findUniqueOrThrow({ where: { id: carteId }, select: { statut: true } })]);
  const voulus = pointsPourMontant(montantFidelite(c), programme.pointsParEuro);
  const ecart = voulus - c.points;
  // Programme en pause ou carte bloquée : aucun gain, mais les retraits passent.
  if (ecart === 0 || (ecart > 0 && (!programme.actif || carte.statut !== "ACTIVE"))) return null;
  const rang = await tx.mouvementPoints.count({ where: { cleUnique: { startsWith: `commande:${id}:` } } });
  const type = ecart < 0 ? (c.annulee ? "ANNULATION" : "CORRECTION") : rang ? "CORRECTION" : "ACHAT";
  const r = await crediter(tx, carteId, ecart, { type, libelle: `Commande ${c.nom} ${c.source === "POS" ? "en boutique" : "sur le site"}`, cleUnique: `commande:${id}:${rang}`, auteur });
  if (!r) return null;
  await tx.commande.update({ where: { id }, data: { points: voulus, carteId } });
  return r;
}

const verrouiller = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM "Commande" WHERE id = ${id} FOR UPDATE`;

/** Met les points en accord avec la commande. Rend la carte modifiée, ou null. */
export async function alignerCommande(c: CommandeLue): Promise<string | null> {
  const programme = await lireProgramme();
  return prisma.$transaction(async (tx) => {
    const etat = { nom: c.nom, source: c.source, creeLe: c.creeLe, majLe: c.majLe, payee: c.payee, annulee: c.annulee, articlesCents: c.articlesCents, encaisseCents: c.encaisseCents };
    await tx.commande.createMany({ data: [{ id: c.id, ...etat }], skipDuplicates: true });
    // Webhook et relevé au même instant : le second attend le premier.
    await verrouiller(tx, c.id);
    const connue = await tx.commande.findUniqueOrThrow({ where: { id: c.id } });
    // Version plus ancienne que celle déjà lue : on n'y touche pas.
    if (connue.majLe > c.majLe) return null;
    await tx.commande.update({ where: { id: c.id }, data: etat });
    // La première carte créditée garde la commande.
    let carteId = connue.carteId;
    // Vente en boutique saisie au scan : la compter ici aussi la doublerait.
    if (!carteId && !(c.source === "POS" && programme.venteBoutique !== "POS")) carteId = await trouverCarte(tx, c);
    if (!carteId) return null;
    return (await appliquerEcart(tx, c.id, carteId)) ? carteId : null;
  });
}

/** Caisse Shopify : le vendeur rattache la vente à la carte scannée, au lieu de taper un montant. */
export async function rattacherCommande(carteId: string, commandeId: string, auteur: NonNullable<Auteur>) {
  return prisma.$transaction(async (tx) => {
    await verrouiller(tx, commandeId);
    const v = await tx.commande.findUnique({ where: { id: commandeId } });
    if (!v) throw new ErreurMetier("Vente introuvable.");
    if (v.carteId) throw new ErreurMetier("Cette vente a déjà donné des points.");
    if (!v.payee || v.annulee) throw new ErreurMetier("Cette vente n'est pas payée ou a été annulée.");
    const carte = await carteActive(tx, carteId);
    const r = await appliquerEcart(tx, commandeId, carteId, auteur);
    if (!r) throw new ErreurMetier("Aucun point à ajouter pour cette vente.");
    await journaliser({ auteur, action: "points.vente", carteId, resume: `${r.gagnes} points pour la vente ${v.nom} (${carte.numero})` }, tx);
    return r;
  });
}

// ---------- Deux façons de lire une commande ----------

/** Commande telle que l'envoient les webhooks Shopify. */
export function depuisWebhook(p: unknown): CommandeLue {
  const o = p as {
    id: number | string; name?: string; source_name?: string; created_at?: string; updated_at?: string; financial_status?: string; cancelled_at?: string | null;
    current_subtotal_price?: string; subtotal_price?: string; total_price?: string; note_attributes?: { name?: string; value?: string }[];
    refunds?: { transactions?: { kind?: string; status?: string; amount?: string }[] }[]; email?: string | null; phone?: string | null; customer?: { email?: string | null; phone?: string | null } | null;
  };
  const rendu = (o.refunds ?? []).flatMap((r) => r.transactions ?? []).filter((t) => t.kind === "refund" && t.status === "success").reduce((n, t) => n + cents(t.amount), 0);
  const creeLe = new Date(o.created_at ?? Date.now());
  return {
    id: String(o.id), nom: o.name ?? String(o.id), source: o.source_name === "pos" ? "POS" : "SITE", creeLe, majLe: new Date(o.updated_at ?? creeLe),
    payee: PAYEE.has((o.financial_status ?? "").toUpperCase()), annulee: !!o.cancelled_at,
    articlesCents: cents(o.current_subtotal_price ?? o.subtotal_price), encaisseCents: cents(o.total_price) - rendu,
    numeroCarte: o.note_attributes?.find((a) => a.name === MARQUE.attributCommande)?.value, email: o.email || o.customer?.email, telephone: o.phone || o.customer?.phone,
  };
}

type Montant = { shopMoney: { amount: string } } | null;
type Noeud = {
  id: string; name: string; sourceName: string | null; createdAt: string; updatedAt: string; cancelledAt: string | null; displayFinancialStatus: string | null;
  customAttributes: { key: string; value: string | null }[]; currentSubtotalPriceSet: Montant; netPaymentSet: Montant; email?: string | null; phone?: string | null;
};
type Page = { orders: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: Noeud[] } };

export const requeteCommandes = (contact: boolean) => `query($q: String!, $apres: String) {
  orders(first: 50, after: $apres, sortKey: UPDATED_AT, query: $q) {
    pageInfo { hasNextPage endCursor }
    nodes {
      id name sourceName createdAt updatedAt cancelledAt displayFinancialStatus
      customAttributes { key value }
      currentSubtotalPriceSet { shopMoney { amount } }
      netPaymentSet { shopMoney { amount } }
      ${contact ? "email phone" : ""}
    }
  }
}`;

export const depuisReleve = (n: Noeud): CommandeLue => ({
  id: n.id.split("/").pop()!, nom: n.name, source: n.sourceName === "pos" ? "POS" : "SITE", creeLe: new Date(n.createdAt), majLe: new Date(n.updatedAt),
  payee: PAYEE.has(n.displayFinancialStatus ?? ""), annulee: !!n.cancelledAt,
  articlesCents: cents(n.currentSubtotalPriceSet?.shopMoney.amount), encaisseCents: cents(n.netPaymentSet?.shopMoney.amount),
  numeroCarte: n.customAttributes.find((a) => a.key === MARQUE.attributCommande)?.value, email: n.email, telephone: n.phone,
});

// ---------- Relevé toutes les 15 minutes ----------

const CLE_DEPUIS = "commandes.depuis", CLE_ETAT = "commandes.etat";
/** Relu à chaque passage : l'index de Shopify a parfois quelques minutes de retard. */
const RECOUVREMENT_MS = 15 * 60_000;
const PAGES_MAX = 20;
const ecrire = (cle: string, valeur: string) => prisma.reglage.upsert({ where: { cle }, create: { cle, valeur }, update: { valeur } });

export type EtatReleve = { ok: boolean; message: string; le: string };
export async function etatReleve(): Promise<EtatReleve | null> {
  const r = await prisma.reglage.findUnique({ where: { cle: CLE_ETAT } });
  return r && (JSON.parse(r.valeur) as EtatReleve);
}
/** Le panier ne promet des points que si le dernier relevé a réussi, il y a moins de deux heures. */
export const releveFiable = (e: EtatReleve | null) => !!e?.ok && Date.now() - new Date(e.le).getTime() < 2 * 3_600_000;

type Lecteur = <T>(b: BoutiqueAcces, query: string, variables: Record<string, unknown>) => Promise<T>;

/** Relit les commandes modifiées depuis le dernier passage. Après une panne, il repart du même point. */
export async function releverCommandes(lire: Lecteur = requeteShopify): Promise<{ lues: number; cartes: string[]; erreur?: string }> {
  const boutique = await prisma.boutique.findUnique({ where: { id: "idz" } });
  if (!boutique) return { lues: 0, cartes: [] };
  const premiere = await prisma.carte.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } });
  const connu = (await prisma.reglage.findUnique({ where: { cle: CLE_DEPUIS } }))?.valeur;
  const depuis = new Date(connu ?? premiere?.createdAt ?? Date.now());
  const q = `updated_at:>='${new Date(depuis.getTime() - RECOUVREMENT_MS).toISOString()}'`;
  const cartes = new Set<string>();
  let lues = 0, repere = depuis, bloque = false, contact = true, erreur: string | undefined;
  const lirePage = async (apres: string | null): Promise<Page> => {
    try {
      return await lire<Page>(boutique, requeteCommandes(contact), { q, apres });
    } catch (e) {
      // E-mail et téléphone dépendent de la formule Shopify : le numéro de carte suffit.
      if (!contact || !(e instanceof ErreurShopify) || !/not approved|email|phone|protected/i.test(e.message)) throw e;
      contact = false;
      return lire<Page>(boutique, requeteCommandes(false), { q, apres });
    }
  };
  try {
    let apres: string | null = null;
    for (let page = 0; page < PAGES_MAX; page++) {
      const { orders } = await lirePage(apres);
      for (const n of orders.nodes) {
        lues++;
        try {
          const id = await alignerCommande(depuisReleve(n));
          if (id) cartes.add(id);
        } catch (e) {
          // Reprise au prochain passage ; les autres commandes continuent.
          bloque = true;
          console.error(`[commandes] ${n.name}`, e instanceof Error ? e.message : e);
        }
        if (!bloque && new Date(n.updatedAt) > repere) repere = new Date(n.updatedAt);
      }
      apres = orders.pageInfo.endCursor;
      if (!orders.pageInfo.hasNextPage) break;
    }
    await ecrire(CLE_DEPUIS, repere.toISOString());
  } catch (e) {
    erreur = e instanceof Error ? e.message.slice(0, 200) : "Erreur inattendue.";
  }
  await ecrire(CLE_ETAT, JSON.stringify({ ok: !erreur, message: erreur ?? (contact ? "" : "Clients reconnus par le numéro de carte seulement."), le: new Date().toISOString() } satisfies EtatReleve));
  for (const id of cartes) await informerCarte(id).catch((e) => console.error("[commandes] envoi", e instanceof Error ? e.message : e));
  return { lues, cartes: [...cartes], erreur };
}

/** Commandes sans carte de plus de 60 jours : inutiles, effacées. */
export const oublierCommandes = () => prisma.commande.deleteMany({ where: { carteId: null, majLe: { lt: new Date(Date.now() - 60 * 86_400_000) } } });
