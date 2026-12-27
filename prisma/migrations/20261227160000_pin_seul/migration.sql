-- Le code PIN suffit : plus d'appareil à autoriser. Les essais se comptent par connexion.
DROP INDEX "Utilisateur_lienHash_key";
DROP INDEX "Utilisateur_appareilHash_key";
ALTER TABLE "Utilisateur" DROP COLUMN "lienHash", DROP COLUMN "lienExpireLe", DROP COLUMN "appareilHash";
ALTER TABLE "TentativeConnexion" RENAME COLUMN "accesId" TO "origine";
ALTER INDEX "TentativeConnexion_accesId_createdAt_idx" RENAME TO "TentativeConnexion_origine_createdAt_idx";
