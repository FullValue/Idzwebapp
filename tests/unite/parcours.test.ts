import { describe, expect, it } from "vitest";
import { chiffrer, dechiffrer } from "@/lib/chiffrement";
import { saisieVersCents } from "@/lib/format";
import { bandePng, bandeSignature, dessinCadeau } from "@/lib/fidelite/dessins";
import { fauteEmail, telephoneCoherent } from "@/lib/fidelite/contact";
import { avancer, composer, heureConvenable, lireNumero, normaliserTelephone, numeroDepuisOctets, pointsPourMontant } from "@/lib/fidelite/parcours";

const P = [100, 250, 500, 1000].map((points) => ({ id: String(points), points, libelle: `Cadeau ${points}`, icone: "CADEAU" }));
const zero = { total: 0, base: 0, tour: 1 };

describe("points", () => {
  it("partie entière du montant payé", () => {
    expect(pointsPourMontant(4590, 1)).toBe(45);
    expect(pointsPourMontant(4590, 2)).toBe(91);
    expect(pointsPourMontant(99, 1)).toBe(0);
    expect(pointsPourMontant(-500, 1)).toBe(0);
  });
  it("1 050 points d'un coup : quatre cadeaux, tour 2, 50 points", () => {
    const r = avancer(zero, 1050, P);
    expect(r).toMatchObject({ total: 1050, base: 1000, tour: 2 });
    expect(r.acquis.map((a) => a.palier.points)).toEqual([100, 250, 500, 1000]);
  });
  it("plusieurs tours d'un coup, puis retour en arrière", () => {
    const r = avancer(zero, 2300, P);
    expect(r).toMatchObject({ base: 2000, tour: 3 });
    expect(r.acquis).toHaveLength(10);
    expect(avancer(r, -1500, P)).toMatchObject({ total: 800, base: 0, tour: 1 });
    expect(avancer(r, -9999, P)).toMatchObject({ total: 0, base: 0, tour: 1 });
    // Dix tours de 1 000, puis des seuils qui montent à 2 000 : tout retirer ramène bien au premier tour.
    expect(avancer({ total: 10_000, base: 10_000, tour: 11 }, -10_000, [{ ...P[0], points: 2000 }])).toMatchObject({ total: 0, base: 0, tour: 1 });
  });
});
describe("saisies", () => {
  it("montants", () => {
    expect(saisieVersCents("45,90")).toBe(4590);
    expect(saisieVersCents(" 1 200 € ")).toBe(120000);
    for (const x of ["", "-3", "12,345", "abc", "1e3"]) expect(saisieVersCents(x)).toBeNull();
  });
  it("numéros de carte : préfixe absent, mal recopié, espaces ; un code promo n'en est pas un", () => {
    const n = numeroDepuisOctets(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 31]));
    expect(n).toMatch(/^IDZ-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    const court = n.slice(4);
    for (const x of [n, n.toLowerCase(), court, court.replace("-", " "), ` ${n.replace("I", "1")} `]) expect(lireNumero(x)).toBe(n);
    expect(lireNumero("IDZ-O1I1-0000")).toBe("IDZ-0111-0000");
    for (const x of ["IDZ10", "", "https://idzfragrances.fr", "IDZ-UUUU-0000"]) expect(lireNumero(x)).toBeNull();
  });
  it("téléphones", () => {
    for (const x of ["06 12 34 56 78", "+33612345678", "0033 6 12 34 56 78", "33612345678", "+33 (0)6 12 34 56 78"]) expect(normaliserTelephone(x)).toBe("+33612345678");
    for (const x of ["12", "+3361234", "", null]) expect(normaliserTelephone(x)).toBeNull();
  });
});
describe("coordonnées", () => {
  it("téléphone cohérent, e-mail bien écrit, fautes de frappe signalées", () => {
    for (const x of ["06 12 34 56 78", "0712345678", "01 34 56 78 90", "+32 470 12 34 56"]) expect(telephoneCoherent(x)).toMatch(/^\+\d+$/);
    for (const x of ["06 00 00 00 00", "0666666666", "061234", "abcdef", ""]) expect(telephoneCoherent(x)).toBeNull();
    for (const x of ["lina@gmail.com", "l.moreau+idz@orange.fr", "contact@idzfragrances.fr"]) expect(fauteEmail(x)).toBeNull();
    for (const x of ["lina", "lina@", "lina@gmail", "li na@gmail.com", "lina..m@gmail.com", "@gmail.com"]) expect(fauteEmail(x)).toBe("Adresse e-mail invalide.");
    expect(fauteEmail("lina@gmial.com")).toBe("Vouliez-vous écrire lina@gmail.com ?");
    expect(fauteEmail("lina@orange.con")).toBe("Vouliez-vous écrire lina@orange.com ?");
  });
});
describe("messages", () => {
  it("retire la phrase dont la valeur n'existe pas", () => {
    expect(composer("Merci {prenom} ! Plus que {manquants} avant : {prochain}.", { prenom: "Lina", points: 3 })).toBe("Merci Lina !");
  });
  it("9 h à 20 h, heure de Paris, été comme hiver", () => {
    expect(heureConvenable(new Date("2026-12-25T08:00:00Z"))).toBe(true);
    expect(heureConvenable(new Date("2026-12-25T07:59:00Z"))).toBe(false);
    expect(heureConvenable(new Date("2026-07-01T18:00:00Z"))).toBe(false);
  });
});
describe("divers", () => {
  it("dessins : cadeaux gagnés, prochain, plus tard ; types inconnus acceptés", () => {
    const s = bandeSignature(P, 120);
    expect(s.match(/class="rt-pris"/g)).toHaveLength(1);
    expect(s.match(/class="rt-cible"/g)).toHaveLength(1);
    expect(s.match(/class="rt-avenir"/g)).toHaveLength(1);
    // Trois paquets visibles : au bout, les derniers.
    expect(bandeSignature(P, 5000).match(/class="rt-pris"/g)).toHaveLength(3);
    expect(bandeSignature([], 0)).toContain("<svg");
    expect(dessinCadeau("INCONNU", "1")).toContain("<svg");
  });
  it("bandeau Wallet : bonnes tailles, grands nombres et tous les cadeaux gagnés acceptés", async () => {
    for (const [paliers, points] of [[P, 0], [P, 1000], [[{ points: 20_000 }], 12_345], [[], 5]] as const) expect(bandeSignature([...paliers], points, "bande")).not.toMatch(/NaN|undefined|width="-/);
    const { default: sharp } = await import("sharp");
    const t = async (l: number, h?: number) => { const m = await sharp(await bandePng(P, 10, 0, l, h)).metadata(); return [m.width, m.height]; };
    expect([await t(1125), await t(375), await t(1032, 336)]).toEqual([[1125, 432], [375, 144], [1032, 336]]);
  });
  it("chiffrement aller-retour, texte illisible en base", () => {
    process.env.CHIFFREMENT_CLE = Buffer.alloc(32, 1).toString("base64");
    const c = chiffrer("secret");
    expect(c).not.toContain("secret");
    expect(dechiffrer(c)).toBe("secret");
  });
});
