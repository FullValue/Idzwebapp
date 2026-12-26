# Carte de fidélité IDZ : le guide

## Au quotidien

| Je veux… | Où |
| --- | --- |
| Ajouter un achat | **Scanner** : lire le QR code (ou taper le numéro), taper le montant payé, valider. |
| Remettre un cadeau | **Scanner**, puis « Remettre ». Un cadeau ne se remet qu'une fois. |
| Offrir ou retirer des points | **Clients**, bouton « + » sur la ligne. |
| Retrouver un client | **Clients** : nom, téléphone, e-mail ou numéro de carte. |
| Prévenir un groupe | **Notifications** : le nombre de clients touchés s'affiche avant l'envoi. Les groupes partent entre 9 h et 20 h. |
| Changer les cadeaux, les points par euro, les textes, le Snapchat | **Cadeaux**. Le site et les cartes suivent tout seuls. |
| Donner un accès à un vendeur | **Cadeaux**, bloc « Accès ». Un vendeur ne voit que le scan. |

**Ventes en boutique.** Deux façons, une seule à la fois (réglage dans **Cadeaux**) : le vendeur tape le montant, ou les ventes viennent de la caisse Shopify et le scan les rattache au client. Ne jamais mélanger : un achat compterait deux fois.

## Essayer en local

```bash
npm run local
```

App : http://localhost:3100. Site avec la carte : http://localhost:3200 (paiement coupé). Comptes d'essai : `COMPTES` dans `prisma/demo.ts`. Vérifications complètes : `npm run verifier`.

## Mettre en ligne (seulement après accord)

1. **Base et hébergement** : projet Vercel (la tâche toutes les 15 minutes demande la formule Pro) et base PostgreSQL. Remplir les variables de `.env.example`, puis `npx prisma migrate deploy`.
2. **Domaine** : `fidelite.idzfragrances.fr` (proposé), dans `APP_URL_PUBLIQUE`. **Ne plus en changer ensuite** : les cartes déjà installées y reviennent chercher leurs points.
3. **Premier accès** : `npm run compte`, avec la base en ligne dans `DATABASE_URL`. Le mot de passe se choisit à ce moment-là.
4. **Shopify** : dans le Dev Dashboard, créer l'app « IDZ Fidélité » avec le droit `read_orders`, demander l'accès aux données client protégées, l'installer sur la boutique. Coller l'identifiant et le secret dans **Cadeaux > Raccordements**. Facultatif : webhooks `orders/create`, `orders/updated` et `orders/cancelled` vers `/api/webhooks/shopify`.
5. **Thème** : recomparer avec la version en ligne, puis envoyer seulement les fichiers de `theme/apres/` (3 modifiés, 4 nouveaux). Originaux dans `theme/avant/`. Activer dans Paramètres du thème > Carte de fidélité.

## Variables

| Nom | Rôle |
| --- | --- |
| `DATABASE_URL` | Base PostgreSQL. |
| `CHIFFREMENT_CLE` | Chiffre l'accès Shopify. Ne jamais la changer. |
| `CRON_SECRET` | Protège la tâche planifiée. |
| `APP_URL_PUBLIQUE`, `SITE_URL_PUBLIQUE` | Adresses de l'app et du site. |
| `APPLE_WALLET_*` | Carte Apple : identifiant, équipe, certificat, clé, certificat intermédiaire G4. |
| `GOOGLE_WALLET_*` | Facultatif. Vide : bouton caché en ligne. |
| `RESEND_API_KEY`, `FIDELITE_EMAIL_EXPEDITEUR` | Facultatif. E-mails. |

## Certificat Apple : expire le 25 janvier 2028

Identifiant `pass.fr.idzfragrances.fidelite`, équipe `4692QV62N6`. À renouveler **avant décembre 2027** sur developer.apple.com > Certificates, avec le même identifiant : sinon, plus de nouvelles cartes ni de mises à jour. La clé privée est sur le Mac, dans `~/Developer/idz-fidelite-secrets/` : à sauvegarder en lieu sûr, jamais dans git.

## Bon à savoir

- Au clic sur une notification, l'iPhone ouvre toujours la carte, jamais un site. L'offre est donc écrite devant la carte pendant 30 jours, avec un lien au dos.
- Tant que les commandes Shopify ne se lisent pas, le panier ne promet aucun point.
- Un paiement express lancé hors du panier ne porte pas le numéro de carte : ses points s'ajoutent à la main.
