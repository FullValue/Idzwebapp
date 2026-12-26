/** Rend les fichiers Liquid de theme/apres comme le ferait Shopify, pour l'aperçu et les tests. */
import fs from "node:fs";
import path from "node:path";
import { Liquid, Tag } from "liquidjs";

export const APRES = path.resolve(import.meta.dirname, "../theme/apres");
export const LOGO_OR = "/images-idz/idz-brand-gold.png";
const LOGO = fs.readFileSync(path.resolve(import.meta.dirname, "sources/idz-brand-logo.liquid"), "utf8");
const echapper = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const lire = (nom) => { const f = path.join(APRES, "snippets", path.basename(nom).replace(/(\.liquid)?$/, ".liquid")); return nom.includes("idz-brand-logo") ? LOGO : fs.existsSync(f) ? fs.readFileSync(f, "utf8") : ""; };
const fsVirtuel = { readFileSync: lire, readFile: async (f) => lire(f), existsSync: () => true, exists: async () => true, contains: () => true, containsSync: () => true, resolve: (_r, f) => f, sep: "/", dirname: () => "" };

export const moteur = new Liquid({ fs: fsVirtuel, cache: false, strictFilters: false, ownPropertyOnly: false });
const muet = (nom) => moteur.registerTag(nom, class extends Tag { constructor(j, reste, l) { super(j, reste, l); while (reste.length) if (reste.shift().name === `end${nom}`) return; } *render() {} });
for (const n of ["doc", "stylesheet", "schema", "form"]) muet(n);
moteur.registerFilter("asset_url", (f) => (f === "idz-brand-gold.png" ? LOGO_OR : `/fidelite-theme/${f}`));
moteur.registerFilter("stylesheet_tag", (u) => `<link rel="stylesheet" href="${u}">`);
moteur.registerFilter("json", (v) => JSON.stringify(v ?? null));
moteur.registerFilter("escape", echapper);
moteur.registerFilter("money", (c) => `€${(Number(c || 0) / 100).toFixed(2)}`);
moteur.registerFilter("money_with_currency", (c) => `€${(Number(c || 0) / 100).toFixed(2)} EUR`);
moteur.registerFilter("t", (k) => k);
moteur.registerFilter("inline_asset_content", (f) => `<svg data-f="${f}"></svg>`);

export const contexte = (app, cart = { items: [], item_count: 0 }, plus = {}) => ({ cart, routes: { cart_update_url: "/cart/update" }, shop: { privacy_policy: { url: "/policies/privacy-policy" } }, settings: { idz_fidelite_active: true, idz_fidelite_url: app, idz_whatsapp_phone: "33664279132", show_add_discount_code: true, show_cart_note: false, currency_code_enabled_cart_total: true, ...plus } });
/** Comme chez Shopify, « cart », « settings »… restent visibles dans un snippet appelé par render. */
export const rendreTexte = (texte, ctx) => moteur.parseAndRender(texte, ctx, { globals: ctx });
export const rendre = (fichier, ctx) => rendreTexte(fs.readFileSync(path.join(APRES, "snippets", `${fichier}.liquid`), "utf8"), ctx);
