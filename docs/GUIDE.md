# Carte de fidélité IDZ : le guide

## Au quotidien

| Je veux… | Où |
| --- | --- |
| Ajouter un achat | **Scanner** : lire le QR code (ou taper le numéro), taper le montant payé, valider. |
| Remettre un cadeau | **Scanner**, puis « Remettre », ou « -10 % » si le client préfère la remise (à faire en caisse). L'un ou l'autre, une seule fois. |
| Offrir ou retirer des points | **Clients**, bouton « + » sur la ligne. |
| Retrouver un client | **Clients** : nom, téléphone, e-mail ou numéro de carte. |
| Prévenir des clients | **Notifications** : choisir un filtre, cocher un client, plusieurs ou tout le filtre, puis écrire le message. Les envois partent entre 9 h et 20 h. |
| Changer les cadeaux, les points par euro, les textes, le Snapchat | **Cadeaux**. Le site et les cartes suivent tout seuls. |
| Changer le code PIN | **Cadeaux**, bloc « Accès ». Les autres appareils sont déconnectés. |

**Ventes en boutique.** Deux façons, une seule à la fois (réglage dans **Cadeaux**) : le vendeur tape le montant, ou les ventes viennent de la caisse Shopify et le scan les rattache au client. Ne jamais mélanger : un achat compterait deux fois.

## Essayer en local

```bash
npm run local
```

App : http://localhost:3100. Site avec la carte : http://localhost:3200 (paiement coupé). Code PIN d'essai : `PIN_ESSAI` dans `prisma/demo.ts`. Vérifications complètes : `npm run verifier`.

## Mettre en ligne (seulement après accord)

Les 10 cadeaux du programme : `npm run cadeaux:en-ligne`, une seule fois. Ensuite, tout se change dans **Cadeaux**.

1. **Base Supabase** : organisation « IDZ », projet `ugcwqacgzxvwqxxedgoq`, en Irlande (`eu-west-1`). L'app est donc réglée sur la région voisine de Vercel (`dub1`). Les 19 tables ont été créées le 27 décembre 2026, toutes fermées à l'API publique. Reste à donner l'adresse à l'app : `npm run base:en-ligne` demande le mot de passe de la base (Supabase > Connect > Reset database password s'il est perdu), le garde dans `.env.en-ligne`, vérifie, et ajoute les tables des versions suivantes. Même adresse dans les variables Vercel, avec les autres noms de `.env.example`. La tâche toutes les 15 minutes demande la formule Pro de Vercel. La formule gratuite de Supabase ne garde pas de sauvegarde : à revoir avant d'avoir de vrais clients.
2. **Domaine** : `fidelite.idzfragrances.fr` (proposé), dans `APP_URL_PUBLIQUE`. **Ne plus en changer ensuite** : les cartes déjà installées y reviennent chercher leurs points.
3. **Code PIN** : `npm run pin:en-ligne` le choisit, ou le change s'il est oublié. L'adresse de l'app est ouverte à tous : le code est la seule protection du fichier clients. Éviter les suites faciles à deviner.
4. **Shopify** : l'app « IDZ Fidélité » est créée et installée sur la boutique depuis le 27 décembre 2026, avec le seul droit `read_orders`. Dans le Dev Dashboard, page « Paramètres » de l'app, valider « Données clients, niveau 1 », puis copier l'identifiant et le secret dans **Cadeaux > Raccordements**. Facultatif : webhooks `orders/create`, `orders/updated` et `orders/cancelled` vers `/api/webhooks/shopify`.
5. **Thème** : recomparer avec la version en ligne, puis envoyer seulement les fichiers de `theme/apres/` (3 modifiés, 4 nouveaux). Originaux dans `theme/avant/`. Activer dans Paramètres du thème > Carte de fidélité.

## Variables

| Nom | Rôle |
| --- | --- |
| `DATABASE_URL` | Base PostgreSQL (Supabase : adresse « Transaction pooler », port 6543). |
| `CHIFFREMENT_CLE` | Chiffre l'accès Shopify. Ne jamais la changer. |
| `CRON_SECRET` | Protège la tâche planifiée. |
| `APP_URL_PUBLIQUE`, `SITE_URL_PUBLIQUE` | Adresses de l'app et du site. |
| `APPLE_WALLET_*` | Carte Apple : identifiant, équipe, certificat, clé, certificat intermédiaire G4. |
| `GOOGLE_WALLET_*` | Facultatif. Vide : bouton caché en ligne. |
| `RESEND_API_KEY`, `FIDELITE_EMAIL_EXPEDITEUR` | Facultatif. E-mails. |

## Certificat Apple : expire le 25 janvier 2028

Identifiant `pass.fr.idzfragrances.fidelite`, équipe `4692QV62N6`. À renouveler **avant décembre 2027** sur developer.apple.com > Certificates, avec le même identifiant : sinon, plus de nouvelles cartes ni de mises à jour. La clé privée est sur le Mac, dans `~/Developer/idz-fidelite-secrets/` : à sauvegarder en lieu sûr, jamais dans git.

## Bon à savoir

- La carte Apple utilise le format « carte de magasin » : points en haut à droite, client à gauche sous le bandeau, QR code tout en bas. Le format affiche d'iOS 27 a été abandonné : il coupe les côtés de l'image et remonte le QR code.
- Messages automatiques : les rappels du programme (bientôt un cadeau, entre deux cadeaux à J+7) vont à tous, sauf à ceux qui ont tout arrêté. Les offres et les envois à la main demandent l'accord du client.
- Le nombre affiché est le total gagné : il ne repart jamais à zéro. Après le dernier cadeau, un nouveau tour de cadeaux commence.
- Au clic sur une notification, l'iPhone ouvre toujours la carte, jamais un site. L'offre est donc écrite devant la carte pendant 30 jours, avec un lien au dos.
- Tant que les commandes Shopify ne se lisent pas, le panier ne promet aucun point.
- Un paiement express lancé hors du panier ne porte pas le numéro de carte : ses points s'ajoutent à la main.
