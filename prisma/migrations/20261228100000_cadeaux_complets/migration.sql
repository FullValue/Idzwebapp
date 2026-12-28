-- Chaque cadeau peut proposer, au choix du client, une remise à partir d'un montant d'achat.
ALTER TABLE "Palier" ADD COLUMN "remise" INTEGER, ADD COLUMN "remiseDes" INTEGER;
ALTER TABLE "Recompense" ADD COLUMN "remise" INTEGER, ADD COLUMN "remiseDes" INTEGER, ADD COLUMN "choix" TEXT;
