# Sierra Reserve — site web

Le catalogue lit les fiches et chambres publiées par l’application HotelPlus depuis la branche Firebase Realtime Database `publicHotels`. Il se rafraîchit automatiquement toutes les 20 secondes. Les fiches, descriptions, villes, services, tarifs et quantités de chambres viennent des données de l’hôtelier. Une image générique est utilisée si aucune image n’est renseignée.

## Mise en service

1. Publiez `HotelPlus/database.rules.json` dans Firebase Realtime Database. La lecture publique est limitée à `publicHotels`; les réservations et profils de compte restent privés.
2. Mettez à jour et relancez l’application mobile avec le code modifié de `HotelPlus/src/components/db/hotelRepository.ts`.
3. Pour les hôtels déjà créés, l’hôtelier doit enregistrer à nouveau sa fiche dans l’application afin de créer sa publication publique. Les chambres enregistrées ensuite seront synchronisées automatiquement.
4. Hébergez le contenu de `SiteHotel` avec un serveur web statique. Le chargement Firebase peut être bloqué si la page est ouverte directement avec une URL `file://`.

Les demandes de réservation du site sont encore une démonstration locale : elles ne sont pas transmises aux hôteliers. Le site dépend d’une connexion Internet pour Firebase et les images.
