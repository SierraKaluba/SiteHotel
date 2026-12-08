# Site web Sierra Reserve

Le site presente les hotels et leurs chambres depuis Firebase Realtime Database. Les voyageurs creent leur compte client sur le site, suivent leurs demandes et peuvent annuler une reservation ou simuler le paiement apres confirmation de l'hotelier.

## Simulation du paiement

Le client clique sur **Simuler le paiement** pour une reservation confirmee. La Cloud Function enregistre une transaction avec le statut `paid` et le fournisseur `demo`; le site affiche explicitement qu'il s'agit d'une simulation. Aucun service de paiement externe n'est appele et aucune carte ni somme d'argent n'est demandee.

## Mise en service

1. Hebergez les fichiers du dossier `SiteHotel` sur un serveur web.
2. Activez l'authentification par e-mail et mot de passe dans Firebase.
3. Suivez [le guide du backend Firebase](../HotelPlus/docs/realtime-database.md) pour migrer les comptes et reservations, puis deployer les fonctions et les regles.

La simulation sert a presenter le parcours de paiement. Elle ne confirme pas un encaissement reel.
