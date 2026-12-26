import { MONOGRAMME } from "./monogramme";

/**
 * Le sillage : un flacon IDZ avance de cadeau en cadeau selon les points. Le
 * même dessin sert à la carte Wallet (image fixe), à la carte en ligne et au
 * site (animés par les classes `rt-`). SVG sans texte : aucune police à installer.
 */
export const BANDE = { largeur: 1125, hauteur: 432 }; // 375 x 144 points Apple, en x3
const VUE = 4; // paquets visibles à la fois : au-delà, la vue suit le flacon
const PAS = 226;

export const TEINTES = `<linearGradient id="or" x2="1" y2="1"><stop stop-color="#a88a5c"/><stop offset=".45" stop-color="#e2cfa9"/><stop offset="1" stop-color="#b99a69"/></linearGradient>
<linearGradient id="creme"><stop stop-color="#faf6ee"/><stop offset=".62" stop-color="#efe7d9"/><stop offset="1" stop-color="#cfc3ae"/></linearGradient>
<linearGradient id="ruban"><stop stop-color="#d9c29b"/><stop offset="1" stop-color="#ab8e66"/></linearGradient>
<linearGradient id="jus" x2="0" y2="1"><stop stop-color="#f0d9a8"/><stop offset="1" stop-color="#b07f3c"/></linearGradient>
<linearGradient id="verre"><stop stop-color="#fff" stop-opacity=".9"/><stop offset=".2" stop-color="#fff" stop-opacity=".3"/><stop offset=".8" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity=".7"/></linearGradient>
<linearGradient id="bois"><stop stop-color="#0c0b0a"/><stop offset=".3" stop-color="#4a433b"/><stop offset=".55" stop-color="#1c1916"/><stop offset="1" stop-color="#0c0b0a"/></linearGradient>`;

type Etat = "pris" | "cible" | "avenir";

/** Paquet cadeau dans un carré de 96 : ouvert (débloqué), clair (le prochain) ou sombre (plus tard). */
export function paquet(etat: Etat): string {
  const eteint = etat === "avenir";
  const papier = eteint ? "#1f1d1b" : "url(#creme)", bord = eteint ? "#2b2826" : "url(#creme)", ruban = eteint ? "#3d3831" : "url(#ruban)";
  const noeud = `<path d="M48 35C38 36 25 33 26 24c1-8 14-7 22 11 8-18 21-19 22-11 1 9-12 12-22 11Z" fill="none" stroke="${ruban}" stroke-width="5" stroke-linejoin="round"/>`;
  const couvercle = `${noeud}<rect x="11" y="35" width="74" height="15" rx="2.500" fill="${bord}"/><rect x="42.500" y="35" width="11" height="15" fill="${ruban}"/>`;
  const corps = `<path d="M15 50h66v33q0 4-4 4H19q-4 0-4-4Z" fill="${papier}"/><path d="M15 50h66v4H15Z" fill="#000" opacity=".16"/><rect x="42.500" y="50" width="11" height="37" fill="${ruban}"/>`;
  if (etat === "pris") return `<g><g transform="translate(2 -13) rotate(-11 11 50)">${couvercle}</g>${corps}<circle cx="48" cy="69" r="13" fill="#000"/><path d="m42 69.500 4.200 4.200 8-8.700" fill="none" stroke="#fff" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  return `${corps}${couvercle}`;
}

/** Le flacon IDZ, dans un cadre de 100 x 150. */
export const FLACON = `<rect x="24" y="0" width="52" height="45" rx="3" fill="url(#bois)"/><path d="M33 2v41M44 2v41M58 2v41M67 2v41" stroke="#000" stroke-opacity=".35" stroke-width="1.500"/><rect x="33" y="45" width="34" height="8" fill="url(#or)"/><rect x="6" y="52" width="88" height="96" rx="9" fill="url(#jus)"/><rect x="6" y="52" width="88" height="96" rx="9" fill="url(#verre)" stroke="#f7ead0" stroke-opacity=".75" stroke-width="1.600"/><rect x="18" y="62" width="64" height="70" rx="2" fill="#12100e"/><rect x="21.500" y="65.500" width="57" height="63" rx="1" fill="none" stroke="url(#or)" stroke-width="1"/><image href="${MONOGRAMME}" x="27" y="79" width="46" height="35"/>`;

export function bandeSillage(paliers: { points: number }[], points: number): string {
  const { largeur: L, hauteur: H } = BANDE;
  const i = paliers.findIndex((p) => p.points > points);
  const suivant = i < 0 ? paliers.length : i;
  const avant = suivant ? paliers[suivant - 1].points : 0;
  const part = i < 0 ? 1 : Math.max(0, points - avant) / (paliers[i].points - avant);
  const debut = Math.max(0, Math.min(suivant - 1, paliers.length - VUE));
  const X = (k: number) => 318 + (k - debut) * PAS;
  // Centre du flacon : entre le dernier paquet ouvert et le prochain, selon les points.
  const cx = suivant === 0 ? 84 + part * 86 : i < 0 ? Math.min(L - 70, X(paliers.length - 1) + 84) : X(suivant - 1) + 62 + part * (PAS - 152);
  const sol = 322;
  const cadeaux = paliers
    .map((_, k) => {
      if (k < debut || k > debut + VUE) return "";
      const etat: Etat = k < suivant ? "pris" : k === suivant ? "cible" : "avenir";
      const t = etat === "cible" ? 214 : 156, cy = sol - t * 0.405;
      return `<ellipse cx="${X(k)}" cy="${sol + 3}" rx="${t * 0.44}" ry="7" fill="#000" opacity=".6"/><g transform="translate(${(X(k) - t / 2).toFixed(1)} ${(cy - t / 2).toFixed(1)}) scale(${(t / 96).toFixed(4)})"><g class="rt-${etat}">${paquet(etat)}</g></g>`;
    })
    .join("");
  const y = 372, x = cx.toFixed(1);
  const vague = (d: number, a: number) => `M-700 ${y + d}C${(cx - 420).toFixed(1)} ${y + d - a} ${(cx - 210).toFixed(1)} ${y + d + a} ${x} ${y + d - 6}`;
  const gouttes = Array.from({ length: 9 }, (_, k) => `<circle cx="${(cx - 62 - k * 34).toFixed(1)}" cy="${y - 14 + Math.sin(k * 1.9) * 17}" r="${(4.6 - k * 0.38).toFixed(1)}" fill="#f4e3bd" opacity="${(0.85 - k * 0.085).toFixed(2)}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${H}" width="${L}" height="${H}"><defs>
<linearGradient id="trainee" gradientUnits="userSpaceOnUse" x1="${(cx - 520).toFixed(1)}" x2="${x}"><stop stop-color="#e3c994" stop-opacity="0"/><stop offset="1" stop-color="#f4e3bd"/></linearGradient>
${TEINTES}</defs>
<rect width="${L}" height="${H}" fill="#000"/><path d="M0 ${sol}H${L}" stroke="#fff" stroke-opacity=".16" stroke-width="2"/>${cadeaux}
<g class="rt-porteur"><g class="rt-sillage" fill="none" stroke="url(#trainee)" stroke-linecap="round"><path d="${vague(0, 34)}" stroke-width="9" opacity=".34"/><path d="${vague(-7, 26)}" stroke-width="3"/><path d="${vague(11, -22)}" stroke-width="2" opacity=".6"/></g>${gouttes}
<ellipse cx="${x}" cy="410" rx="56" ry="7" fill="#000" opacity=".6"/><g transform="translate(${(cx - 46).toFixed(1)} 268) scale(.92)"><g class="rt-flacon">${FLACON}</g></g></g></svg>`;
}

/** PNG du bandeau, à la largeur demandée. `hauteur` : recadrage exact pour Google Wallet. */
export async function bandePng(paliers: { points: number }[], points: number, largeur: number, hauteur?: number): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  return sharp(Buffer.from(bandeSillage(paliers, points)))
    .resize(largeur, hauteur ?? Math.round((largeur * BANDE.hauteur) / BANDE.largeur), { fit: "cover" })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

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
