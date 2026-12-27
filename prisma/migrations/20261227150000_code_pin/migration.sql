-- L'e-mail et le mot de passe laissent la place à un appareil autorisé et un code PIN.
DROP INDEX "Utilisateur_email_key";
ALTER TABLE "Utilisateur" DROP COLUMN "email", DROP COLUMN "motDePasseHash", ADD COLUMN "lienHash" TEXT, ADD COLUMN "lienExpireLe" TIMESTAMP(3), ADD COLUMN "appareilHash" TEXT;
CREATE UNIQUE INDEX "Utilisateur_lienHash_key" ON "Utilisateur"("lienHash");
CREATE UNIQUE INDEX "Utilisateur_appareilHash_key" ON "Utilisateur"("appareilHash");
ALTER TABLE "TentativeConnexion" RENAME COLUMN "email" TO "accesId";
ALTER INDEX "TentativeConnexion_email_createdAt_idx" RENAME TO "TentativeConnexion_accesId_createdAt_idx";
