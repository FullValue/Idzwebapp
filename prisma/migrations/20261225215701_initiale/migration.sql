-- CreateTable
CREATE TABLE "Utilisateur" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'VENDEUR',
    "motDePasseHash" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Utilisateur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "jetonHash" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TentativeConnexion" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "reussie" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TentativeConnexion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Journal" (
    "id" TEXT NOT NULL,
    "auteurNom" TEXT NOT NULL DEFAULT 'Système',
    "action" TEXT NOT NULL,
    "carteId" TEXT,
    "resume" TEXT NOT NULL,
    "details" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Journal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reglage" (
    "cle" TEXT NOT NULL,
    "valeur" TEXT NOT NULL,

    CONSTRAINT "Reglage_pkey" PRIMARY KEY ("cle")
);

-- CreateTable
CREATE TABLE "Compteur" (
    "cle" TEXT NOT NULL,
    "valeur" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Compteur_pkey" PRIMARY KEY ("cle")
);

-- CreateTable
CREATE TABLE "Programme" (
    "id" TEXT NOT NULL DEFAULT 'idz',
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "nom" TEXT NOT NULL DEFAULT 'Carte IDZ',
    "pointsParEuro" INTEGER NOT NULL DEFAULT 1,
    "bonusBienvenue" INTEGER NOT NULL DEFAULT 0,
    "venteBoutique" TEXT NOT NULL DEFAULT 'MONTANT',
    "lienWhatsapp" TEXT,
    "banniereTitre" TEXT NOT NULL,
    "banniereTexte" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Programme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Palier" (
    "id" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "libelle" TEXT NOT NULL,
    "description" TEXT,
    "icone" TEXT NOT NULL DEFAULT 'CADEAU',
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Palier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Carte" (
    "id" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "jeton" TEXT NOT NULL,
    "prenom" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "telephone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "pointsTotal" INTEGER NOT NULL DEFAULT 0,
    "pointsBase" INTEGER NOT NULL DEFAULT 0,
    "tour" INTEGER NOT NULL DEFAULT 1,
    "statut" TEXT NOT NULL DEFAULT 'ACTIVE',
    "accordOffres" BOOLEAN NOT NULL DEFAULT false,
    "accordLe" TIMESTAMP(3),
    "accordOrigine" TEXT,
    "accordTexte" TEXT,
    "arretLe" TIMESTAMP(3),
    "source" TEXT NOT NULL DEFAULT 'SITE',
    "appleAjouteeLe" TIMESTAMP(3),
    "googleAjouteeLe" TIMESTAMP(3),
    "whatsappLe" TIMESTAMP(3),
    "dernierAchatLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "majLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Carte_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MouvementPoints" (
    "id" TEXT NOT NULL,
    "carteId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "libelle" TEXT NOT NULL,
    "cleUnique" TEXT NOT NULL,
    "auteurNom" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MouvementPoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recompense" (
    "id" TEXT NOT NULL,
    "carteId" TEXT NOT NULL,
    "palierId" TEXT NOT NULL,
    "tour" INTEGER NOT NULL,
    "libelle" TEXT NOT NULL,
    "icone" TEXT NOT NULL DEFAULT 'CADEAU',
    "points" INTEGER NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'DISPONIBLE',
    "debloqueeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remiseLe" TIMESTAMP(3),
    "remisePar" TEXT,

    CONSTRAINT "Recompense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Commande" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'SITE',
    "creeLe" TIMESTAMP(3) NOT NULL,
    "majLe" TIMESTAMP(3) NOT NULL,
    "payee" BOOLEAN NOT NULL,
    "annulee" BOOLEAN NOT NULL,
    "articlesCents" INTEGER NOT NULL,
    "encaisseCents" INTEGER NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 0,
    "carteId" TEXT,

    CONSTRAINT "Commande_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Scenario" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "declencheur" TEXT NOT NULL,
    "seuil" INTEGER,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Scenario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EtapeScenario" (
    "id" TEXT NOT NULL,
    "scenarioId" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,
    "delaiMinutes" INTEGER NOT NULL DEFAULT 0,
    "titre" TEXT NOT NULL,
    "message" TEXT NOT NULL,

    CONSTRAINT "EtapeScenario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campagne" (
    "id" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "segment" TEXT NOT NULL,
    "total" INTEGER NOT NULL DEFAULT 0,
    "auteurNom" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Campagne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Envoi" (
    "id" TEXT NOT NULL,
    "carteId" TEXT NOT NULL,
    "scenarioId" TEXT,
    "campagneId" TEXT,
    "declencheur" TEXT,
    "titre" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "prevuLe" TIMESTAMP(3) NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'PREVU',
    "canaux" TEXT,
    "erreur" TEXT,
    "envoyeLe" TIMESTAMP(3),
    "cleUnique" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Envoi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppareilWallet" (
    "id" TEXT NOT NULL,
    "carteId" TEXT NOT NULL,
    "appareilId" TEXT NOT NULL,
    "jetonPush" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppareilWallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Boutique" (
    "id" TEXT NOT NULL DEFAULT 'idz',
    "domaine" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "secretChiffre" TEXT NOT NULL,
    "jetonChiffre" TEXT,
    "jetonExpireLe" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Boutique_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Utilisateur_email_key" ON "Utilisateur"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_jetonHash_key" ON "Session"("jetonHash");

-- CreateIndex
CREATE INDEX "Session_utilisateurId_idx" ON "Session"("utilisateurId");

-- CreateIndex
CREATE INDEX "TentativeConnexion_email_createdAt_idx" ON "TentativeConnexion"("email", "createdAt");

-- CreateIndex
CREATE INDEX "Journal_createdAt_idx" ON "Journal"("createdAt");

-- CreateIndex
CREATE INDEX "Journal_carteId_idx" ON "Journal"("carteId");

-- CreateIndex
CREATE INDEX "Compteur_createdAt_idx" ON "Compteur"("createdAt");

-- CreateIndex
CREATE INDEX "Palier_actif_points_idx" ON "Palier"("actif", "points");

-- CreateIndex
CREATE UNIQUE INDEX "Carte_numero_key" ON "Carte"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "Carte_jeton_key" ON "Carte"("jeton");

-- CreateIndex
CREATE UNIQUE INDEX "Carte_telephone_key" ON "Carte"("telephone");

-- CreateIndex
CREATE UNIQUE INDEX "Carte_email_key" ON "Carte"("email");

-- CreateIndex
CREATE INDEX "Carte_createdAt_idx" ON "Carte"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MouvementPoints_cleUnique_key" ON "MouvementPoints"("cleUnique");

-- CreateIndex
CREATE INDEX "MouvementPoints_carteId_createdAt_idx" ON "MouvementPoints"("carteId", "createdAt");

-- CreateIndex
CREATE INDEX "MouvementPoints_createdAt_idx" ON "MouvementPoints"("createdAt");

-- CreateIndex
CREATE INDEX "Recompense_statut_idx" ON "Recompense"("statut");

-- CreateIndex
CREATE UNIQUE INDEX "Recompense_carteId_palierId_tour_key" ON "Recompense"("carteId", "palierId", "tour");

-- CreateIndex
CREATE INDEX "Commande_carteId_creeLe_idx" ON "Commande"("carteId", "creeLe");

-- CreateIndex
CREATE INDEX "Scenario_declencheur_idx" ON "Scenario"("declencheur");

-- CreateIndex
CREATE INDEX "EtapeScenario_scenarioId_ordre_idx" ON "EtapeScenario"("scenarioId", "ordre");

-- CreateIndex
CREATE UNIQUE INDEX "Envoi_cleUnique_key" ON "Envoi"("cleUnique");

-- CreateIndex
CREATE INDEX "Envoi_statut_prevuLe_idx" ON "Envoi"("statut", "prevuLe");

-- CreateIndex
CREATE INDEX "Envoi_carteId_createdAt_idx" ON "Envoi"("carteId", "createdAt");

-- CreateIndex
CREATE INDEX "Envoi_scenarioId_idx" ON "Envoi"("scenarioId");

-- CreateIndex
CREATE INDEX "AppareilWallet_carteId_idx" ON "AppareilWallet"("carteId");

-- CreateIndex
CREATE UNIQUE INDEX "AppareilWallet_appareilId_carteId_key" ON "AppareilWallet"("appareilId", "carteId");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MouvementPoints" ADD CONSTRAINT "MouvementPoints_carteId_fkey" FOREIGN KEY ("carteId") REFERENCES "Carte"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recompense" ADD CONSTRAINT "Recompense_carteId_fkey" FOREIGN KEY ("carteId") REFERENCES "Carte"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Commande" ADD CONSTRAINT "Commande_carteId_fkey" FOREIGN KEY ("carteId") REFERENCES "Carte"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EtapeScenario" ADD CONSTRAINT "EtapeScenario_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Envoi" ADD CONSTRAINT "Envoi_carteId_fkey" FOREIGN KEY ("carteId") REFERENCES "Carte"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Envoi" ADD CONSTRAINT "Envoi_campagneId_fkey" FOREIGN KEY ("campagneId") REFERENCES "Campagne"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppareilWallet" ADD CONSTRAINT "AppareilWallet_carteId_fkey" FOREIGN KEY ("carteId") REFERENCES "Carte"("id") ON DELETE CASCADE ON UPDATE CASCADE;
