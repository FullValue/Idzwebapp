import { describe, expect, it } from "vitest";
import { verifierIdentifiants } from "@/lib/auth/connexion";
import { hacherMotDePasse, motDePasseInvalide } from "@/lib/auth/motdepasse";
import { prisma } from "@/lib/db";

const MDP = "un-mot-de-passe-de-test";
const compte = async (email: string, plus = {}) => prisma.utilisateur.create({ data: { email, nom: "T", role: "VENDEUR", motDePasseHash: await hacherMotDePasse(MDP), ...plus } });

describe("connexion", () => {
  it("bon mot de passe accepté, compte fermé refusé, 10 caractères au moins", async () => {
    await compte("a@t.fr");
    await compte("ferme@t.fr", { actif: false });
    expect((await verifierIdentifiants(" A@t.fr ", MDP)).email).toBe("a@t.fr");
    await expect(verifierIdentifiants("ferme@t.fr", MDP)).rejects.toThrow("incorrect");
    expect(motDePasseInvalide("123456789")).not.toBeNull();
    expect(motDePasseInvalide("1234567890")).toBeNull();
  });
  it("cinq erreurs : bloqué 15 minutes même avec le bon mot de passe, puis rouvert", async () => {
    await compte("b@t.fr");
    for (let i = 0; i < 5; i++) await expect(verifierIdentifiants("b@t.fr", "faux-mot-de-passe")).rejects.toThrow("incorrect");
    await expect(verifierIdentifiants("b@t.fr", MDP)).rejects.toThrow("15 minutes");
    await prisma.tentativeConnexion.updateMany({ where: { email: "b@t.fr" }, data: { createdAt: new Date(Date.now() - 16 * 60_000) } });
    await expect(verifierIdentifiants("b@t.fr", MDP)).resolves.toBeTruthy();
  });
  it("une connexion réussie remet le compteur à zéro", async () => {
    await compte("c@t.fr");
    for (let i = 0; i < 4; i++) await verifierIdentifiants("c@t.fr", "faux").catch(() => {});
    await verifierIdentifiants("c@t.fr", MDP);
    for (let i = 0; i < 4; i++) await verifierIdentifiants("c@t.fr", "faux").catch(() => {});
    await expect(verifierIdentifiants("c@t.fr", MDP)).resolves.toBeTruthy();
  });
});
