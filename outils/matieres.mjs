/**
 * Fabrique une fois la soie, le grand logo et les lettres de la carte (lib/fidelite/matieres.ts).
 * Les lettres deviennent des tracés : le serveur en ligne n'a aucune police installée.
 * Polices libres (licence OFL) dans outils/sources/polices : Jost et Bodoni Moda.
 */
import fs from "node:fs";
import path from "node:path";
import opentype from "opentype.js";
import sharp from "sharp";

const R = path.resolve(import.meta.dirname, ".."), L = 1125, H = 432;
const police = (n) => { const b = fs.readFileSync(path.join(R, "outils/sources/polices", n)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
/** { lettre: [largeur, tracé] }, pour une taille de 100. */
const lettres = (f, liste) => Object.fromEntries([...liste].filter((c) => f.charToGlyphIndex(c) > 0).map((c) => [c, [Math.round(f.getAdvanceWidth(c, 100) * 10) / 10, f.getPath(c, 0, 0, 100).toPathData(1)]]));
const suite = (a, b) => String.fromCodePoint(...Array.from({ length: b - a + 1 }, (_, i) => a + i));

/** Soie noire : plis larges et doux, reflet fin sur chaque arête, fondus vers le noir de la carte. */
const px = Buffer.alloc(L * H * 3);
const pli = (u, v) => u * 1.5 + v * 0.62 + 0.17 * Math.sin(u * 3.1 + v * 2.6 + 0.4) + 0.075 * Math.sin(u * 6.4 - v * 4.2 + 1.1) + 0.03 * Math.sin(u * 2 + v * 11);
for (let y = 0; y < H; y++) {
  const v = (y / L) * 1.9, f = Math.min(1, y / H / 0.16) * Math.min(1, (1 - y / H) / 0.2), fondu = f * f * (3 - 2 * f);
  for (let x = 0; x < L; x++) {
    const u = (x / L) * 1.9, p = pli(u, v), a = 0.5 + 0.5 * Math.sin(p * 9.2), b = 0.5 + 0.5 * Math.sin(p * 20.5 + 1.7 + u * 1.3), q = 0.5 + 0.5 * Math.sin(p * 4.1 + 0.8);
    const lumiere = 0.1 + 0.42 * a ** 2.2 * (0.45 + 0.55 * q) + 0.16 * b ** 3 * a + 0.32 * a ** 14 * q;
    // Le grain léger évite les bandes visibles dans un dégradé aussi sombre.
    const g = lumiere * 66 * fondu * (1 + 0.035 * Math.sin((x * 0.9 + y) * 2.1)) + ((((x * 73) ^ (y * 151)) % 7) - 3) * 0.16 * fondu;
    [1.05, 0.95, 0.85].forEach((t, k) => { px[(y * L + x) * 3 + k] = Math.max(0, Math.min(255, g * t)); });
  }
}
const soie = await sharp(px, { raw: { width: L, height: H, channels: 3 } }).jpeg({ quality: 82, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();

const source = path.join(R, "outils/sources/idz-brand-gold.png"), { width: W } = await sharp(source).metadata();
const zone = Object.fromEntries(Object.entries({ left: 198, top: 200, width: 472, height: 355 }).map(([k, v]) => [k, Math.floor((v * W) / 2172)]));
const { data: logo, info } = await sharp(await sharp(await sharp(source).extract(zone).png().toBuffer()).trim().png().toBuffer()).resize({ width: 480 }).png({ compressionLevel: 9, palette: true, colours: 128 }).toBuffer({ resolveWithObject: true });

const uri = (type, b) => `data:image/${type};base64,${b.toString("base64")}`;
fs.writeFileSync(path.join(R, "lib/fidelite/matieres.ts"), `/** Fabriqué par outils/matieres.mjs. Ne pas modifier à la main. */
export type Lettres = Record<string, [number, string]>;
export const SOIE = ${JSON.stringify(uri("jpeg", soie))};
export const LOGO = { uri: ${JSON.stringify(uri("png", logo))}, ratio: ${(info.height / info.width).toFixed(4)} };
export const TEXTE: Lettres = ${JSON.stringify(lettres(police("jost.ttf"), suite(32, 126) + suite(0xa0, 0xff) + "œŒŸ’‘“”–—…€"))};
export const CHIFFRES: Lettres = ${JSON.stringify(lettres(police("bodoni.ttf"), "0123456789\u00a0"))};
`);
console.log(`soie ${soie.length}, logo ${logo.length}, fichier ${fs.statSync(path.join(R, "lib/fidelite/matieres.ts")).size} octets`);
