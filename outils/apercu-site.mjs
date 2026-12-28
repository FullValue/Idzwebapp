/**
 * Aperçu local du site : le vrai site IDZ, lu en direct, avec la carte de fidélité ajoutée par-dessus.
 * Rien n'est écrit dans le thème en ligne. Le panier est un panier de visiteur ordinaire ; le paiement est
 * coupé et les statistiques de visite sont bloquées.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { APRES, contexte, LOGO_OR, rendre } from "./liquide.mjs";

const SITE = "https://idzfragrances.fr", PORT = 3200;
const TYPES = { ".css": "text/css", ".js": "text/javascript", ".png": "image/png" };
const COUPE = /^\/(checkouts?|cart\/c)(\/|$)/, STATS = /monorail|\/api\/collect|\/wpm@|web-pixels|trekkie|\/sf_private_access/;
const page = (titre, texte) => `<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width"><body style="font:17px/1.5 -apple-system,sans-serif;max-width:34ch;margin:18vh auto;padding:0 20px"><h1 style="font-size:28px;line-height:1.1">${titre}</h1><p>${texte}</p><p><a href="/">Revenir au site</a></p>`;

/** Remplace le champ code promo du thème par le champ de la carte, comme theme/apres/snippets/cart-summary.liquid. */
async function panierAvecCarte(html, cookie, app) {
  if (!html.includes('class="cart-totals"')) return html;
  const cart = await (await fetch(`${SITE}/cart.js`, { headers: { cookie, accept: "application/json" } })).json();
  if (!cart.item_count) return html;
  return html.replaceAll(/<div class="cart-actions">[\s\S]*?(?=<div class="cart-totals__container)/g, "@@CARTE@@").split("@@CARTE@@").reduce(async (av, ap) => { const debut = await av, id = /shopify-section-(template--[\w-]+|cart-drawer-section)(?![\s\S]*shopify-section-(?:template--[\w-]+|cart-drawer-section))/.exec(debut)?.[1] ?? "cart-drawer-section"; return debut + (await rendre("idz-fidelite-code", { ...contexte(app, cart), section_id: id })) + ap; });
}

http.createServer(async (req, res) => {
  const hote = (req.headers.host ?? `localhost:${PORT}`).split(":")[0], app = `http://${hote}:3100`, url = new URL(req.url, `http://${hote}`);
  const finir = (code, type, corps) => { res.writeHead(code, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store" }); res.end(corps); };
  try {
    if (url.pathname.startsWith("/fidelite-theme/")) { const f = path.join(APRES, "assets", path.basename(url.pathname)); return fs.existsSync(f) ? finir(200, TYPES[path.extname(f)] ?? "text/plain", fs.readFileSync(f)) : finir(404, "text/plain", ""); }
    if (url.pathname === LOGO_OR) { res.writeHead(200, { "content-type": "image/png", "cache-control": "max-age=3600" }); return res.end(fs.readFileSync(path.join(import.meta.dirname, "sources/idz-brand-gold.png"))); }
    if (STATS.test(url.pathname)) return finir(204, "text/plain", "");
    if (COUPE.test(url.pathname)) return finir(200, "text/html", page("Paiement coupé", "Ceci est un essai local : aucune commande ne part. Sur le vrai site, le paiement s'ouvrirait ici."));
    const morceaux = [];
    for await (const m of req) morceaux.push(m);
    const corps = Buffer.concat(morceaux);
    if (req.method === "POST" && url.pathname === "/cart" && /checkout/.test(corps.toString())) return finir(200, "text/html", page("Paiement coupé", "Ceci est un essai local : aucune commande ne part."));
    const entetes = Object.fromEntries(Object.entries(req.headers).filter(([k]) => ["cookie", "accept", "accept-language", "content-type", "user-agent", "x-requested-with"].includes(k)));
    const r = await fetch(SITE + url.pathname + url.search, { method: req.method, headers: entetes, body: corps.length ? corps : undefined, redirect: "manual", signal: AbortSignal.timeout(20_000) });
    const poses = r.headers.getSetCookie(), type = r.headers.get("content-type") ?? "";
    res.setHeader("set-cookie", poses.map((c) => c.replace(/;\s*(domain=[^;]*|secure|samesite=none)/gi, "")));
    const jar = new Map((req.headers.cookie ?? "").split("; ").filter(Boolean).map((c) => [c.split("=")[0], c]));
    for (const c of poses) { const v = c.split(";")[0]; jar.set(v.split("=")[0], v); }
    const cookie = [...jar.values()].join("; ");
    if (r.headers.get("location")) res.setHeader("location", r.headers.get("location").replace(SITE, ""));
    res.setHeader("cache-control", "no-store");
    if (type) res.setHeader("content-type", type);
    if (/text\/html/.test(type)) {
      let html = await panierAvecCarte(await r.text(), cookie, app);
      // La version déjà en ligne laisse la place à celle de theme/apres.
      html = html.replace(/<link[^>]*idz-fidelite\.css[^>]*>[\s\S]*?idz-fidelite\.js[^>]*><\/script>/, "");
      if (html.includes("</body>")) {
        res.setHeader("content-security-policy", `connect-src 'self' ${app} https://cdn.shopify.com ${SITE}/cdn/`);
        html = html.replace(/(href|action)="https:\/\/idzfragrances\.fr(\/[^"]*)?"/g, (_, a, p) => `${a}="${p ?? "/"}"`).replace("</body>", () => "@@FIN@@").replace("@@FIN@@", await rendre("idz-fidelite", contexte(app)).then((x) => () => `${x}</body>`));
      }
      res.writeHead(r.status);
      return res.end(html);
    }
    if (/json/.test(type) || /^\/cart\/\w+(\.js)?$/.test(url.pathname) || url.pathname === "/cart.js") {
      const texte = await r.text();
      let j = null;
      try { j = JSON.parse(texte); } catch { /* laissé tel quel */ }
      const sections = j && (j.sections ?? (url.searchParams.has("sections") ? j : null));
      if (sections) { for (const [k, v] of Object.entries(sections)) if (typeof v === "string") sections[k] = await panierAvecCarte(v, cookie, app); res.writeHead(r.status); return res.end(JSON.stringify(j)); }
      res.writeHead(r.status);
      return res.end(texte);
    }
    res.writeHead(r.status);
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error("[aperçu]", url.pathname, e.message);
    if (!res.headersSent) finir(502, "text/html", page("Site injoignable", "Vérifie la connexion Internet, puis recharge."));
    else res.end();
  }
}).listen(PORT, () => console.log(`Aperçu du site : http://localhost:${PORT}`));
