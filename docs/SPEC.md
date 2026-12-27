# Critères d'acceptation

| Critère | Vérifié par |
| --- | --- |
| Carte créée depuis le site en moins d'une minute, sur téléphone | Parcours dans l'aperçu local |
| La carte s'ajoute à Apple Wallet et ses points changent seuls | Signature vérifiée. **Reste à faire sur un vrai iPhone, avec l'app en ligne** |
| 45,90 € donnent 45 points, un double clic n'en donne pas 90 | `points.test.ts` et écran de scan |
| 1 050 points : quatre cadeaux, tour 2, 50 points | `points.test.ts` |
| Commande payée : points sans la livraison ; relue : rien ; remboursée : points rendus | `commandes.test.ts`. **Reste à faire avec une vraie commande** |
| Un cadeau ne se remet qu'une fois | `points.test.ts` |
| Notification sur l'écran verrouillé, offre devant la carte, lien vers le site | `api.test.ts` et aperçu. **Écran verrouillé : vrai iPhone** |
| Offres arrêtées : plus aucune offre | `messages.test.ts` et aperçu |
| Taper le téléphone d'un autre ne montre jamais sa carte | `api.test.ts` |
| Carte bloquée : ne gagne rien, ne se scanne pas | `points.test.ts`, `commandes.test.ts` |
| Sans connexion, aucune page de gestion ne s'ouvre | Contrôle des cinq pages |
| Le code PIN ne marche que sur un appareil autorisé ; cinq erreurs bloquent 15 minutes | `acces.test.ts` |
| Le champ du panier accepte carte et code promo | Aperçu, avec un vrai code de la boutique |
| Case décochée : aucune trace sur le site | `theme.test.ts` |
