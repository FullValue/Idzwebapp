/**
 * Fabrique une fois le grand logo et les lettres de la carte (lib/fidelite/matieres.ts).
 * Les lettres deviennent des tracés : le serveur en ligne n'a aucune police installée.
 * Polices libres (licence OFL) dans outils/sources/polices : Jost et Bodoni Moda.
 */
import fs from "node:fs";
import path from "node:path";
import opentype from "opentype.js";
import sharp from "sharp";

const R = path.resolve(import.meta.dirname, "..");
const suite = (a, b) => String.fromCodePoint(...Array.from({ length: b - a + 1 }, (_, i) => a + i));
const police = (n) => { const b = fs.readFileSync(path.join(R, "outils/sources/polices", n)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
/** { lettre: [largeur, tracé] }, pour une taille de 100. */
const lettres = (f, liste) => Object.fromEntries([...liste].filter((c) => f.charToGlyphIndex(c) > 0).map((c) => [c, [Math.round(f.getAdvanceWidth(c, 100) * 10) / 10, f.getPath(c, 0, 0, 100).toPathData(1)]]));

const source = path.join(R, "outils/sources/idz-brand-gold.png"), { width: W } = await sharp(source).metadata();
const zone = Object.fromEntries(Object.entries({ left: 198, top: 200, width: 472, height: 355 }).map(([k, v]) => [k, Math.floor((v * W) / 2172)]));
const { data: logo, info } = await sharp(await sharp(await sharp(source).extract(zone).png().toBuffer()).trim().png().toBuffer()).resize({ width: 480 }).png({ compressionLevel: 9, palette: true, colours: 128 }).toBuffer({ resolveWithObject: true });

fs.writeFileSync(path.join(R, "lib/fidelite/matieres.ts"), `/** Fabriqué par outils/matieres.mjs. Ne pas modifier à la main. */
export type Lettres = Record<string, [number, string]>;
export const LOGO = { uri: ${JSON.stringify(`data:image/png;base64,${logo.toString("base64")}`)}, ratio: ${(info.height / info.width).toFixed(4)} };
export const TEXTE: Lettres = ${JSON.stringify(lettres(police("jost.ttf"), suite(32, 126) + suite(0xa0, 0xff) + "œŒŸ’‘“”–—…€"))};
export const CHIFFRES: Lettres = ${JSON.stringify(lettres(police("bodoni.ttf"), "0123456789\u00a0"))};
`);
console.log(`logo ${logo.length}, fichier ${fs.statSync(path.join(R, "lib/fidelite/matieres.ts")).size} octets`);
