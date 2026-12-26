# Carte de fidélité IDZ

Next.js 16 (docs : `node_modules/next/dist/docs/`), Prisma, PostgreSQL. Lire `docs/GUIDE.md`.

- Essai local : `npm run local`. Tout vérifier : `npm run verifier` (types, style, tests, construction).
- Rien en ligne (app, base, thème Shopify) sans accord explicite. Le thème en ligne se lit par l'API, jamais depuis une vieille copie.
- Toute variation de points passe par `crediter()` avec une clé unique, dans une transaction.
- Le jeton d'une carte est secret : jamais dans le QR code, les journaux ou une adresse envoyée à Shopify.
- L'API publique ne rend ni téléphone, ni e-mail, ni nom de famille.
- Textes : « vous » pour les clients, « tu » dans l'app de gestion. Fond noir pur, sans halo.
