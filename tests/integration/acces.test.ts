import { beforeAll, describe, expect, it } from "vitest";
import { autoriserAppareil, creerAcces, definirPin, lireAppareil, pinInvalide, renouvelerLien, verifierPin } from "@/lib/auth/appareils";
import { prisma } from "@/lib/db";

const PIN = "7391";
const jetonDe = (lien: string) => lien.split("#appareil=")[1];
const appareil = async (nom: string) => { const jeton = await autoriserAppareil(jetonDe(await creerAcces(nom, "VENDEUR"))); return { jeton, id: (await lireAppareil(jeton))!.id }; };
beforeAll(() => definirPin(PIN));

describe("appareils et code PIN", () => {
  it("le bon code ne sert à rien sans appareil autorisé", async () => {
    await expect(verifierPin(undefined, PIN)).rejects.toThrow("pas autorisé");
    await expect(verifierPin("jeton-invente-par-quelqu-un", PIN)).rejects.toThrow("pas autorisé");
    // Le lien pas encore ouvert ne vaut pas un appareil.
    await expect(verifierPin(jetonDe(await creerAcces("Pas ouvert", "DIRECTION")), PIN)).rejects.toThrow("pas autorisé");
  });
  it("appareil autorisé et bon code : accepté ; accès fermé : refusé", async () => {
    const a = await appareil("a");
    expect((await verifierPin(a.jeton, PIN)).id).toBe(a.id);
    await prisma.utilisateur.update({ where: { id: a.id }, data: { actif: false } });
    await expect(verifierPin(a.jeton, PIN)).rejects.toThrow("pas autorisé");
  });
  it("un lien ne sert qu'une fois, même ouvert deux fois au même instant, et expire", async () => {
    const lien = jetonDe(await creerAcces("b", "VENDEUR"));
    const r = await Promise.allSettled([autoriserAppareil(lien), autoriserAppareil(lien)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    await expect(autoriserAppareil(lien)).rejects.toThrow("déjà servi");
    const vieux = jetonDe(await creerAcces("vieux", "VENDEUR"));
    await prisma.utilisateur.updateMany({ where: { nom: "vieux" }, data: { lienExpireLe: new Date(Date.now() - 1000) } });
    await expect(autoriserAppareil(vieux)).rejects.toThrow("plus valable");
    await expect(autoriserAppareil("")).rejects.toThrow();
  });
  it("nouveau lien ouvert : l'ancien appareil et ses sessions sont coupés", async () => {
    const a = await appareil("c");
    await prisma.session.create({ data: { jetonHash: "x", utilisateurId: a.id, expireLe: new Date(Date.now() + 1e6) } });
    const neuf = await autoriserAppareil(jetonDe(await renouvelerLien(a.id)));
    expect(await lireAppareil(a.jeton)).toBeNull();
    expect((await lireAppareil(neuf))?.id).toBe(a.id);
    expect(await prisma.session.count({ where: { utilisateurId: a.id } })).toBe(0);
  });
  it("cinq erreurs : bloqué 15 minutes même avec le bon code, puis rouvert", async () => {
    const a = await appareil("d");
    for (let i = 0; i < 5; i++) await expect(verifierPin(a.jeton, "0000")).rejects.toThrow("incorrect");
    await expect(verifierPin(a.jeton, PIN)).rejects.toThrow("15 minutes");
    await prisma.tentativeConnexion.updateMany({ where: { accesId: a.id }, data: { createdAt: new Date(Date.now() - 16 * 60_000) } });
    await expect(verifierPin(a.jeton, PIN)).resolves.toBeTruthy();
  });
  it("une connexion réussie remet le compteur à zéro", async () => {
    const a = await appareil("e");
    for (let i = 0; i < 4; i++) await verifierPin(a.jeton, "0000").catch(() => {});
    await verifierPin(a.jeton, PIN);
    for (let i = 0; i < 4; i++) await verifierPin(a.jeton, "0000").catch(() => {});
    await expect(verifierPin(a.jeton, PIN)).resolves.toBeTruthy();
  });
  it("le code : 4 à 12 chiffres, jamais en clair en base, le changer ferme les sessions", async () => {
    for (const faux of ["123", "abcd", "12 34", "1234567890123", ""]) expect(pinInvalide(faux)).not.toBeNull();
    expect((await prisma.reglage.findUniqueOrThrow({ where: { cle: "pin" } })).valeur).not.toContain(PIN);
    const a = await appareil("f");
    await prisma.session.create({ data: { jetonHash: "y", utilisateurId: a.id, expireLe: new Date(Date.now() + 1e6) } });
    await definirPin("4826");
    expect(await prisma.session.count()).toBe(0);
    await expect(verifierPin(a.jeton, PIN)).rejects.toThrow("incorrect");
    await definirPin(PIN);
  });
});
