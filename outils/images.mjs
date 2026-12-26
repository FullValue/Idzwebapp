/** Fabrique une fois les logos (site, carte en ligne, Wallet) à partir du logo doré IDZ. */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
const R = path.resolve(import.meta.dirname, "..");
const source = path.join(R, "outils/sources/idz-brand-gold.png");
// Cadrage du thème (viewBox sur une image de 2172 px), ramené à la taille réelle du fichier.
const { width: W } = await sharp(source).metadata();
const zone = (l) => Object.fromEntries(Object.entries({ left: 198, top: 200, width: l, height: 355 }).map(([k, v]) => [k, Math.floor((v * W) / 2172)]));
// Deux passes : sharp rogne toujours avant de cadrer.
const decouper = async (l) => sharp(await sharp(source).extract(zone(l)).png().toBuffer()).trim().png().toBuffer();
const complet = await decouper(1790), mono = await decouper(472);
const uni = async (img, c) => { const { width, height } = await sharp(img).metadata(); const a = await sharp(img).ensureAlpha().extractChannel("alpha").toBuffer(); return sharp({ create: { width, height, channels: 3, background: c } }).joinChannel(a).png().toBuffer(); };
const ecrire = (nom, b) => fs.writeFileSync(path.join(R, nom), b);
for (const [n, img] of [["logo", complet], ["monogramme", mono]]) {
  ecrire(`public/images/${n}-or.png`, await sharp(img).resize({ width: n === "logo" ? 720 : 320 }).png({ compressionLevel: 9 }).toBuffer());
  ecrire(`public/images/${n}-blanc.png`, await sharp(await uni(img, "#ffffff")).resize({ width: n === "logo" ? 720 : 320 }).png({ compressionLevel: 9 }).toBuffer());
  ecrire(`public/images/${n}-noir.png`, await sharp(await uni(img, "#0f0e0d")).resize({ width: n === "logo" ? 720 : 320 }).png({ compressionLevel: 9 }).toBuffer());
}
const carre = async (t, marge) => { const l = Math.round(t * (1 - marge * 2)); const m = await sharp(mono).resize({ width: l, height: l, fit: "inside" }).toBuffer(); return sharp({ create: { width: t, height: t, channels: 4, background: "#000000" } }).composite([{ input: m }]).png({ compressionLevel: 9 }).toBuffer(); };
ecrire("public/images/icone-512.png", await carre(512, 0.18));
ecrire("app/icon.png", await carre(96, 0.14));
ecrire("app/apple-icon.png", await carre(180, 0.18));
ecrire("public/images/logo-wallet.png", await carre(660, 0.24));
// Images de la carte Apple, gardées dans le code : la fonction en ligne n'a aucun fichier à chercher.
const w = {};
for (const [s, k] of [["", 1], ["@2x", 2], ["@3x", 3]]) {
  w[`icon${s}.png`] = await carre(29 * k, 0.1);
  w[`logo${s}.png`] = await sharp(complet).resize({ width: 150 * k, height: 40 * k, fit: "inside" }).png({ compressionLevel: 9 }).toBuffer();
}
ecrire("lib/fidelite/images-wallet.ts", `/** Fabriqué par outils/images.mjs. Ne pas modifier à la main. */\nexport const IMAGES_WALLET: Record<string, string> = ${JSON.stringify(Object.fromEntries(Object.entries(w).map(([n, b]) => [n, b.toString("base64")])), null, 1)};\n`);
const petit = await sharp(mono).resize({ width: 150 }).png({ compressionLevel: 9, palette: true, colours: 64 }).toBuffer();
ecrire("lib/fidelite/monogramme.ts", `/** Fabriqué par outils/images.mjs. */\nexport const MONOGRAMME = "data:image/png;base64,${petit.toString("base64")}";\n`);
console.log("logos prêts", petit.length, "octets pour le monogramme");
