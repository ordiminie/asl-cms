# Design — Story s35b-annonces-moderation

Pas de nouveau design : la modération par le bureau a été dessinée avec s35 entière, avant sa scission
du 4 décembre 2026. Les écrans de cette story sont ceux de
`docs/designs/s35a-annonces-socle-membre.md`, sections **E** (« Petites annonces » du bureau,
`/bureau/annonces`) et **F** (examiner, rejeter, modifier puis accepter, supprimer), avec leurs états
(§ « States ») et la maquette de référence `docs/designs/s35a-annonces-socle-membre.html`. Aucun
composant ni jeton nouveau : tout est composé à partir du design system.

## Corrections à appliquer à l'exécution

- **F1, historique sans le décideur** (arbitrage du 4 décembre 2026) : « Rejetée le … : « motif »,
  puis renvoyée après correction », **sans « par … »**. La maquette HTML, qui l'écrit, n'est pas
  retouchée.
- **Formulaire du bureau (F3)** : mêmes cinq champs et mêmes règles que le formulaire du membre, avec
  ses propres libellés (titre, alerte `Info`, « Accepter avec ces modifications », « Annuler »).
- **Design system** : l'écran de modération, dernier manque relevé par le design de s35a, est inscrit
  en **§3.21** de `docs/design-system.md` (§3.18 est pris par s31).

Vérification visuelle : pas de nouvelle maquette, donc pas de passe à 1280 et 390 px ici ; celle de
la maquette de s35a s'applique.
