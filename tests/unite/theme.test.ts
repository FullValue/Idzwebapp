import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contexte, rendre, rendreTexte } from "../../outils/liquide.mjs";

const R = path.resolve(import.meta.dirname, "../../theme"), lire = (f: string) => fs.readFileSync(path.join(R, f), "utf8");
const cart = { item_count: 2, total_price: 11900, attributes: { "Carte IDZ": "IDZ-0123-ABCD" }, cart_level_discount_applications: [{ type: "discount_code", title: "IDZ10", total_allocated_amount: 1190 }], items: [{ line_level_discount_allocations: [{ discount_application: { type: "discount_code", title: "<b>X" } }] }] };
const net = (s: string) => s.replace(/\s+/g, " ").trim();
const resume = (d: string, plus = {}, c: object = cart) => rendreTexte(lire(`${d}/snippets/cart-summary.liquid`), { ...contexte("https://app.test", c as never, plus), section_id: "cart-drawer-section" });

describe("thème", () => {
  it("case décochée ou adresse vide : le panier et la page sont exactement ceux d'avant", async () => {
    for (const plus of [{ idz_fidelite_active: false }, { idz_fidelite_url: "" }]) {
      expect(net(await resume("apres", plus))).toBe(net(await resume("avant", plus)));
      expect(net(await rendre("idz-fidelite", contexte("https://app.test", undefined, plus)))).toBe("");
    }
  });
  it("case cochée : un seul champ, code du thème retiré, total et numéro joints, codes échappés", async () => {
    const html = await resume("apres");
    expect(html.match(/<input/g)).toHaveLength(1);
    expect(html).not.toContain("cart-discount-component");
    expect(html).toContain('data-total="11900"');
    expect(html).toContain('data-carte="IDZ-0123-ABCD"');
    expect(html).toContain('data-fid-promo="IDZ10"');
    expect(html).not.toContain("<b><b>X");
    expect(await resume("apres", {}, { ...cart, item_count: 0 })).not.toContain("data-fid-code");
  });
  it("ne change que les trois fichiers prévus du thème, et le balisage Google reste en place", () => {
    const avant = lire("avant/layout/theme.liquid"), apres = lire("apres/layout/theme.liquid");
    expect(apres.replace("    {% render 'idz-fidelite' %}\n", "")).toBe(avant);
    expect(apres).toContain("google-site-verification");
    const s0 = JSON.parse(lire("avant/config/settings_schema.json")), s1 = JSON.parse(lire("apres/config/settings_schema.json"));
    expect(s1.slice(0, -1)).toEqual(s0);
    expect(s1.at(-1).settings.map((x: { id: string }) => x.id)).toEqual(["idz_fidelite_active", "idz_fidelite_url"]);
    expect(s1.at(-1).settings[0].default).toBe(false);
  });
  it("aucune trace de l'ancienne marque", () => {
    for (const f of ["assets/idz-fidelite.js", "assets/idz-fidelite.css", "snippets/idz-fidelite.liquid", "snippets/idz-fidelite-code.liquid"]) expect(lire(`apres/${f}`)).not.toMatch(/rdm|fourgon/i);
  });
});
