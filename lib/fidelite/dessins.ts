import { nombre } from "@/lib/format";
import { CHIFFRES, LOGO, TEXTE, type Lettres } from "./matieres";

/**
 * Le bandeau de la carte : les cadeaux posés sur une ligne d'or qui rejoint le
 * logo IDZ, sur fond noir. Le même dessin sert à Apple et Google Wallet
 * (image fixe, avec les points écrits), à la carte en ligne et au site (animés
 * par les classes `rt-`). Tout est tracé : aucune police à installer.
 */
export const BANDE = { largeur: 1125, hauteur: 432 }; // 375 x 144 points Apple, en x3
/** Hauteur visible quand les points sont écrits à côté par la page. */
const HAUTEUR_SEULE = 320;
const VUE = 3; // paquets visibles à la fois : au-delà, la vue suit le prochain

const degrade = (id: string, arrets: [number, string][], sens = 'x2="0" y2="1"') => `<linearGradient id="${id}" ${sens}>${arrets.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const OR: [number, string][] = [[0, "#7c5632"], [0.16, "#d9aa7a"], [0.34, "#f4d9b4"], [0.55, "#c8966a"], [0.8, "#e6bd90"], [1, "#7c5632"]];
const BRONZE: [number, string][] = [[0, "#17110c"], [0.2, "#3a2b1f"], [0.5, "#271c14"], [0.78, "#3e2e21"], [1, "#140f0a"]];
const BIAIS = 'x2="1" y2="1"', AILE = 'x2="1" y2=".3"', PLAT = 'x2="1" y2="0"';
/** Dégradés communs, tirés de l'or du logo. */
export const TEINTES = [
  degrade("orh", OR), degrade("orv", OR, PLAT), degrade("brv", BRONZE, PLAT),
  degrade("orb", [[0, "#8f6540"], [0.3, "#e2b688"], [0.48, "#f7e0c0"], [0.68, "#cf9f71"], [1, "#946a44"]], BIAIS),
  degrade("noir", [[0, "#26211d"], [0.5, "#15120f"], [1, "#0b0908"]], BIAIS), degrade("noirc", [[0, "#332c26"], [1, "#191512"]]),
  degrade("ora", [[0, "#8a603a"], [0.3, "#dcb083"], [0.62, "#f8e2c3"], [1, "#b98757"]], AILE), degrade("ori", [[0, "#3c2717"], [0.6, "#7a5433"], [1, "#a87a4f"]], PLAT), degrade("orn", [[0, "#94683f"], [0.38, "#f8e2c3"], [0.7, "#d5a678"], [1, "#7c5632"]], PLAT),
  degrade("bra", [[0, "#1d1610"], [0.6, "#4a382a"], [1, "#2a1f16"]], AILE), degrade("bri", [[0, "#0d0a07"], [1, "#1d1610"]], PLAT), degrade("brn", [[0, "#1d1610"], [0.4, "#4a382a"], [1, "#1d1610"]], PLAT),
].join("");

type Etat = "pris" | "cible" | "avenir";

/** Nœud de satin : deux boucles et leur attache, centré sur 0, large d'environ 430. */
export function noeud(teinte: "or" | "br"): string {
  const aile = (s: number) => `<g transform="scale(${s} 1)"><path d="M6-16C52-92 150-142 214-112C262-88 246-14 190 12C130 38 56 30 6 18Z" fill="url(#${teinte}a)"/><path d="M30-4C76-58 146-90 184-72C210-58 198-18 166-4C122 14 70 10 30-4Z" fill="url(#${teinte}i)"/></g>`;
  return `${aile(-1)}${aile(1)}<path d="M-30-34C-10-42 10-42 30-34C36-10 36 12 30 36C10 43-10 43-30 36C-36 12-36-10-30-34Z" fill="url(#${teinte}n)"/>`;
}

/** Paquet cadeau dans un carré de 96, posé à 87 : doré et ouvert (gagné), noir au ruban d'or (le prochain) ou éteint (plus tard). */
export function paquet(etat: Etat): string {
  const pris = etat === "pris", cible = etat === "cible", papier = pris ? "url(#orb)" : "url(#noir)", ruban = pris ? "#0d0b09" : cible ? "url(#orv)" : "url(#brv)";
  const bord = pris ? "" : ` stroke="${cible ? "#b98a5e" : "#33281e"}" stroke-width=".8"`;
  const couvercle = `<g transform="translate(48 24.500) scale(.142)">${noeud(etat === "avenir" ? "br" : "or")}</g><rect x="11" y="26" width="74" height="12.600" rx="1.200" fill="url(#${pris ? "orb" : "noirc"})"${bord}/><rect x="43.200" y="26" width="9.600" height="12.600" fill="${ruban}"/>`;
  return `<rect x="15.500" y="38.600" width="65" height="48.400" fill="${papier}"${bord}/><rect x="15.500" y="38.600" width="65" height="2.600" opacity=".3"/><rect x="43.200" y="38.600" width="9.600" height="48.400" fill="${ruban}"/>${pris ? `<g transform="translate(0 -7.400) rotate(-9 11 38.600)">${couvercle}</g>` : couvercle}`;
}

/** Lettre dessinable la plus proche : « ş » devient « s ». */
const proche = (c: string, lettres: Lettres) => (lettres[c] ? c : ({ ı: "i", ł: "l", Ł: "L", đ: "d", Đ: "D" }[c] ?? c.normalize("NFD")[0]));
/** Texte en tracés. Une lettre inconnue (emoji) est sautée. Trop long : réduit, puis coupé. */
function ecrire(texte: string, x: number, y: number, o: { taille: number; couleur: string; lettres?: Lettres; espace?: number; max?: number; min?: number; gras?: boolean }): { svg: string; largeur: number } {
  const { couleur, lettres = TEXTE, espace = 0, max = Infinity } = o;
  let signes = [...texte.normalize("NFC")].map((c) => proche(c, lettres)).filter((c) => lettres[c]), taille = o.taille;
  const largeur = () => signes.reduce((n, c) => n + (lettres[c][0] * taille) / 100 + espace, 0) - espace;
  if (largeur() > max) taille = Math.max(o.min ?? taille, (taille * max) / largeur());
  if (largeur() > max) { while (signes.length > 1 && largeur() > max) signes = [...signes.slice(0, -2), "…"]; }
  let dx = 0;
  const traces = signes.map((c) => { const [l, d] = lettres[c], t = d && `<path transform="translate(${dx.toFixed(1)}) scale(${(taille / 100).toFixed(4)})" d="${d}"/>`; dx += (l * taille) / 100 + espace; return t; }).join("");
  return { svg: `<g transform="translate(${x} ${y})" fill="${couleur}"${o.gras ? ` stroke="${couleur}" stroke-width="5.500" stroke-linejoin="round"` : ""}>${traces}</g>`, largeur: largeur() };
}

const etoile = (x: number, y: number, r: number) => `<path class="rt-etoile" d="M${x} ${y - r}Q${x + r * 0.12} ${y - r * 0.12} ${x + r} ${y}Q${x + r * 0.12} ${y + r * 0.12} ${x} ${y + r}Q${x - r * 0.12} ${y + r * 0.12} ${x - r} ${y}Q${x - r * 0.12} ${y - r * 0.12} ${x} ${y - r}Z" fill="#f8e2c3"/>`;

/**
 * seule : la page écrit les points à côté. bande : bandeau des cartes Wallet.
 * affiche : image de toute la carte (iOS 27) : le bandeau, puis la ligne d'infos. Le QR code la couvre à partir de 253 points sur 448 au plus haut.
 * base : points des tours finis, ajoutés aux nombres écrits seulement.
 */
type Forme = "seule" | "bande" | "affiche";
export type Info = { label: string; value: string };
export const AFFICHE = { largeur: 1074, hauteur: 1344 }; // 358 x 448 points Apple, en x3

export function bandeSignature(paliers: { points: number }[], points: number, forme: Forme = "seule", infos: Info[] = [], base = 0): string {
  const { largeur: L, hauteur: H } = BANDE;
  const trouve = paliers.findIndex((p) => p.points > points), suivant = trouve < 0 ? paliers.length : trouve;
  const avant = suivant ? paliers[suivant - 1].points : 0, part = trouve < 0 ? 1 : Math.max(0, points - avant) / (paliers[trouve].points - avant);
  const debut = Math.max(0, Math.min(suivant - 1, paliers.length - VUE)), sol = 262, l = 318, x = L - l - 40;
  const X = (k: number) => 112 + (k - debut) * 212 + (k > suivant ? 14 : 0);
  const cadeaux = paliers.map((_, k) => {
    if (k < debut || k >= debut + VUE) return "";
    const etat: Etat = k < suivant ? "pris" : k === suivant ? "cible" : "avenir", e = (etat === "cible" ? 196 : 132) / 74;
    const lueurs = etat === "cible" ? `${X(k) > 130 ? etoile(X(k) - 112, 82, 13) : ""}${etoile(X(k) + 104, 56, 16)}${etoile(X(k) + 122, 112, 8)}` : "";
    return `<g transform="translate(${(X(k) - 48 * e).toFixed(1)} ${(sol - 87 * e).toFixed(1)}) scale(${e.toFixed(4)})"><g class="rt-${etat}">${paquet(etat)}</g></g>${lueurs}`;
  }).join("");
  let bas = "";
  if (forme !== "seule") {
    const ligne = 396, taille = 118, petit = 25, moyen = 46, insecable = (n: number) => nombre(n).replace(/\s/g, "\u00a0");
    const n = ecrire(insecable(base + points), 40, ligne, { taille, couleur: "url(#orb)", lettres: CHIFFRES });
    const mot = ecrire(base + points > 1 ? "POINTS" : "POINT", 56 + n.largeur, ligne, { taille: petit, couleur: "#dcb083", espace: petit * 0.14 });
    const but = trouve < 0 ? "" : insecable(base + paliers[trouve].points), fin = ecrire(but, 0, 0, { taille: moyen, couleur: "#dcb083", lettres: CHIFFRES }).largeur;
    const g = Math.max(400, 56 + n.largeur + mot.largeur + 48), place = L - 40 - g - (but ? fin + 24 : 0);
    const barre = (w: number, c: string) => `<rect x="${g.toFixed(1)}" y="${(ligne - moyen * 0.45).toFixed(1)}" width="${w.toFixed(1)}" height="9" rx="4.500" fill="${c}"/>`;
    bas = `${n.svg}${mot.svg}${barre(place, "#3a2b1f")}${barre(Math.max(9, place * part), "url(#orv)")}${but && ecrire(but, Math.round(L - 40 - fin), ligne, { taille: moyen, couleur: "#dcb083", lettres: CHIFFRES }).svg}`;
  }
  const corps = `${cadeaux}<rect y="${sol}" width="${x + 8}" height="9" fill="url(#orh)"/><image href="${LOGO.uri}" x="${x}" y="${(sol + 9 - l * LOGO.ratio * 0.795).toFixed(1)}" width="${l}" height="${(l * LOGO.ratio).toFixed(1)}"/>${bas}`;
  const cadre = (l: number, h: number, haut: number, contenu: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${haut} ${l} ${h}" width="${l}" height="${h}"><defs>${TEINTES}</defs><rect y="${haut}" width="${l}" height="${h}"/>${contenu}</svg>`;
  if (forme === "affiche") {
    // Première info à gauche, la suivante à droite, comme Apple le fait sous un bandeau. La gauche prend la place que la droite laisse.
    const LIBELLE = { taille: 34, couleur: "#dcb083", espace: 2.5, gras: true, min: 25 }, VALEUR = { taille: 50, couleur: "#fff", min: 36 };
    const [gauche, droite] = infos, prise = droite ? Math.max(ecrire(droite.label, 0, 0, { ...LIBELLE, max: 500 }).largeur, ecrire(droite.value, 0, 0, { ...VALEUR, max: 500 }).largeur) + 40 : 0;
    const poser = (f: Info | undefined, max: number, aDroite: boolean) => f ? ([[f.label, 488, LIBELLE], [f.value, 546, VALEUR]] as const).map(([t, y, o]) => ecrire(t, aDroite ? L - 40 - ecrire(t, 0, y, { ...o, max }).largeur : 40, y, { ...o, max }).svg).join("") : "";
    const lignes = poser(gauche, L - 80 - prise, false) + poser(droite, 500, true);
    return cadre(AFFICHE.largeur, AFFICHE.hauteur, 0, `<g transform="translate(0 150) scale(${(AFFICHE.largeur / L).toFixed(4)})">${corps}${lignes}</g>`);
  }
  return forme === "bande" ? cadre(L, H, 0, corps) : cadre(L, HAUTEUR_SEULE, 20, corps);
}

async function png(svg: string, largeur: number, hauteur: number): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  return sharp(Buffer.from(svg)).resize(largeur, hauteur, { fit: "cover" }).png({ compressionLevel: 9 }).toBuffer();
}
/** PNG du bandeau, à la largeur demandée. `hauteur` : recadrage exact pour Google Wallet. */
export const bandePng = (paliers: { points: number }[], points: number, base: number, largeur: number, hauteur = Math.round((largeur * BANDE.hauteur) / BANDE.largeur)) => png(bandeSignature(paliers, points, "bande", [], base), largeur, hauteur);
/** PNG de toute la carte Apple, `echelle` : 1, 2 ou 3. */
export const affichePng = (paliers: { points: number }[], points: number, base: number, infos: Info[], echelle: number) => png(bandeSignature(paliers, points, "affiche", infos, base), 358 * echelle, 448 * echelle);

/** Dessin de chaque type de cadeau, dans un carré de 96. `id` : dégradés propres à chaque dessin. */
export function dessinCadeau(type: string, id: string): string {
  const i = `c${id}`;
  const fiole = (x: number, h: number) => `<rect x="${x + 2.500}" y="${80 - h}" width="8" height="9" rx="1.500" fill="url(#${i}b)"/><rect x="${x + 3.500}" y="${88 - h}" width="6" height="3" fill="url(#${i}o)"/><rect x="${x}" y="${91 - h}" width="13" height="${h - 5}" rx="3.500" fill="url(#${i}j)" stroke="#8d6f3f" stroke-opacity=".5"/><path d="M${x + 3} ${95 - h}v${h - 13}" stroke="#fff" stroke-width="1.800" stroke-linecap="round" opacity=".7"/>`;
  const flacon = (l: number, h: number, motif = "") => { const x = 48 - l / 2, y = 88 - h; return `<rect x="${48 - l * 0.3}" y="${y - 24}" width="${l * 0.6}" height="21" rx="2" fill="url(#${i}b)"/><rect x="${48 - l * 0.2}" y="${y - 4}" width="${l * 0.4}" height="5" fill="url(#${i}o)"/><rect x="${x}" y="${y}" width="${l}" height="${h}" rx="5" fill="url(#${i}j)" stroke="#8d6f3f" stroke-opacity=".55" stroke-width="1.200"/><path d="M${x + 4} ${y + 6}v${h - 13}" stroke="#fff" stroke-width="2.400" stroke-linecap="round" opacity=".75"/>${motif || `<rect x="${x + l * 0.18}" y="${y + h * 0.2}" width="${l * 0.64}" height="${h * 0.55}" fill="#14120f"/><path d="M${48 - l * 0.14} ${y + h * 0.475}h${l * 0.28}" stroke="#d9c29b" stroke-width="2"/>`}`; };
  const corps: Record<string, string> = {
    ECHANTILLONS: [10, 26, 41.5, 57, 73].map((x, k) => fiole(x, [40, 52, 60, 52, 40][k])).join(""),
    VOYAGE: `<rect x="35" y="8" width="26" height="33" rx="4" fill="url(#${i}b)"/><rect x="35" y="41" width="26" height="4" fill="url(#${i}o)"/><rect x="35" y="45" width="26" height="43" rx="4" fill="url(#${i}l)"/><path d="M42 66h12" stroke="#d9c29b" stroke-width="2.200"/><path d="M39.500 13v70" stroke="#fff" stroke-width="1.800" opacity=".28"/>`,
    FLACON: flacon(44, 52),
    MYSTERE: `${flacon(58, 56, `<path d="M40.500 54.500a7.700 7.700 0 1 1 11 7c-2.500 1.200-3.500 2.500-3.500 5M48 73.500v.1" fill="none" stroke="#14120f" stroke-width="5" stroke-linecap="round"/>`)}`,
  };
  const dessin = corps[type] ?? `<path d="M48 35C38 36 25 33 26 24c1-8 14-7 22 11 8-18 21-19 22-11 1 9-12 12-22 11Z" fill="none" stroke="url(#${i}r)" stroke-width="5" stroke-linejoin="round"/><rect x="15" y="48" width="66" height="39" rx="3" fill="#171411"/><rect x="11" y="35" width="74" height="15" rx="2.500" fill="#26211c"/><rect x="42.500" y="35" width="11" height="52" fill="url(#${i}r)"/>`;
  return `<svg viewBox="0 0 96 96" aria-hidden="true"><defs><linearGradient id="${i}o" x2="1" y2="1"><stop stop-color="#8d6f3f"/><stop offset=".45" stop-color="#f4e3bd"/><stop offset="1" stop-color="#bd9a62"/></linearGradient><linearGradient id="${i}r"><stop stop-color="#d9c29b"/><stop offset="1" stop-color="#ab8e66"/></linearGradient><linearGradient id="${i}b"><stop stop-color="#0c0b0a"/><stop offset=".3" stop-color="#574e44"/><stop offset=".6" stop-color="#1c1916"/><stop offset="1" stop-color="#0c0b0a"/></linearGradient><linearGradient id="${i}j" x2="0" y2="1"><stop stop-color="#fbf1da"/><stop offset=".3" stop-color="#ecd19a"/><stop offset="1" stop-color="#b4853f"/></linearGradient><linearGradient id="${i}l" x2="0" y2="1"><stop stop-color="#41372b"/><stop offset="1" stop-color="#14120f"/></linearGradient></defs>${dessin}</svg>`;
}
