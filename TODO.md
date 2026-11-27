# TODO PresenceHub

## Tableau de bord opérationnel
- [x] Afficher les indicateurs du jour : présents, absents, retards et taux de présence.
- [x] Afficher une synthèse par entité et une tendance hebdomadaire.
- [x] Afficher les dernières activités de pointage et les alertes utiles.

## Authentification et rôles
- [x] Permettre l’authentification des comptes administrateur et utilisateur.
- [x] Autoriser l’administrateur à gérer les comptes utilisateurs.
- [x] Restreindre les opérations sensibles selon le rôle connecté.

## Gestion des entités
- [x] Gérer les fiches et listes des élèves.
- [x] Gérer les fiches et listes du personnel et des enseignants.
- [x] Gérer les participants aux formations existantes.
- [x] Gérer les classes, services et groupes de formation.
- [x] Rechercher, filtrer et consulter le détail d’une entité.

## Présences et historiques
- [x] Enregistrer une présence par entité, date et statut.
- [x] Supporter les statuts présent, absent, en retard et excusé.
- [x] Consulter les présences par catégorie, date, statut et période historique.
- [x] Exporter les résultats au format CSV.

## Données et API
- [x] Persister les utilisateurs, entités et présences dans MySQL avec Prisma ORM.
- [x] Exposer les routes Express pour authentification, entités, utilisateurs et présences.
- [x] Ajouter les validations serveur et la gestion des erreurs.
