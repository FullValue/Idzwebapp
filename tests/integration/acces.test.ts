import { beforeEach, describe, expect, it } from "vitest";
import { definirPin, pinInvalide, verifierPin } from "@/lib/auth/pin";
import { prisma } from "@/lib/db";

const PIN = "7391";
beforeEach(async () => { await prisma.tentativeConnexion.deleteMany(); await definirPin(PIN); });

describe("code PIN", () => {
  it("bon code accepté de partout, avec un seul compte d'équipe ; mauvais code refusé", async () => {
    const [a, b] = [await verifierPin("1.1.1.1", PIN), await verifierPin("2.2.2.2", PIN)];
    expect([a.id, a.role, b.id]).toEqual(["equipe", "DIRECTION", "equipe"]);
    for (const faux of ["0000", "", "73910", "abcd"]) await expect(verifierPin("1.1.1.1", faux)).rejects.toThrow("incorrect");
  });
  it("cinq erreurs : bloqué 15 minutes même avec le bon code, puis rouvert", async () => {
    for (let i = 0; i < 5; i++) await expect(verifierPin("3.3.3.3", "0000")).rejects.toThrow("incorrect");
    await expect(verifierPin("3.3.3.3", PIN)).rejects.toThrow("15 minutes");
    await expect(verifierPin("4.4.4.4", PIN)).resolves.toBeTruthy();
    await prisma.tentativeConnexion.updateMany({ data: { createdAt: new Date(Date.now() - 16 * 60_000) } });
    await expect(verifierPin("3.3.3.3", PIN)).resolves.toBeTruthy();
  });
  it("vingt essais au même instant : jamais plus de cinq codes vérifiés", async () => {
    const r = await Promise.allSettled(Array.from({ length: 20 }, () => verifierPin("5.5.5.5", "0000")));
    expect(r.filter((x) => x.status === "rejected" && String(x.reason).includes("incorrect")).length).toBeLessThanOrEqual(5);
  });
  it("une connexion réussie remet le compteur à zéro", async () => {
    for (let i = 0; i < 4; i++) await verifierPin("6.6.6.6", "0000").catch(() => {});
    await verifierPin("6.6.6.6", PIN);
    for (let i = 0; i < 4; i++) await verifierPin("6.6.6.6", "0000").catch(() => {});
    await expect(verifierPin("6.6.6.6", PIN)).resolves.toBeTruthy();
  });
  it("cent erreurs en une heure, même de partout : plus aucun essai", async () => {
    await prisma.tentativeConnexion.createMany({ data: Array.from({ length: 100 }, (_, i) => ({ origine: `o${i}`, reussie: false })) });
    await expect(verifierPin("7.7.7.7", PIN)).rejects.toThrow("plus tard");
  });
  it("4 à 12 chiffres ; ni le code ni l'adresse en clair ; le changer ferme les sessions", async () => {
    for (const faux of ["123", "abcd", "12 34", "1234567890123", ""]) expect(pinInvalide(faux)).not.toBeNull();
    const u = await verifierPin("8.8.8.8", PIN);
    expect((await prisma.reglage.findUniqueOrThrow({ where: { cle: "pin" } })).valeur).not.toContain(PIN);
    expect((await prisma.tentativeConnexion.findFirstOrThrow()).origine).not.toContain("8.8.8.8");
    await prisma.session.create({ data: { jetonHash: "y", utilisateurId: u.id, expireLe: new Date(Date.now() + 1e6) } });
    await definirPin("4826");
    expect(await prisma.session.count()).toBe(0);
    await expect(verifierPin("8.8.8.8", PIN)).rejects.toThrow("incorrect");
  });
});
