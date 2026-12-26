-- La chaîne WhatsApp laisse la place à Snapchat.
ALTER TABLE "Programme" DROP COLUMN "lienWhatsapp", ADD COLUMN "lienSnapchat" TEXT DEFAULT 'https://www.snapchat.com/add/idz-fragrances';
ALTER TABLE "Carte" RENAME COLUMN "whatsappLe" TO "snapchatLe";
