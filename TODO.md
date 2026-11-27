# TODO PresenceHub

## Tableau de bord opérationnel
- [x] Afficher les indicateurs du jour : présents, absents, retards et taux de présence.
- [x] Afficher une synthèse par entité et une tendance hebdomadaire.
- [x] Afficher les dernières activités de pointage et les alertes utiles.

## Authentification et rôles
- [x] Permettre l’authentification des comptes administrateur et utilisateur.
- [x] Autoriser l’administrateur à gérer les comptes utilisateurs.
- [x] Affecter chaque compte utilisateur à son espace; réserver la vue globale à l’administrateur.
- [x] Restreindre les opérations sensibles selon le rôle connecté et l’espace affecté.

## Espaces de gestion
- [x] Séparer les espaces établissement scolaire et centre de formation.
- [x] Rattacher chaque personne, groupe et compte utilisateur à son espace.
- [x] Permettre à l’administrateur global de consulter tous les espaces et de sélectionner un espace.
- [x] Isoler les listes, tableaux de bord, pointages et historiques côté API.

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
