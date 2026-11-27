# PresenceHub — plan de conception

## Objectif
PresenceHub est une application web de suivi quotidien des présences dans un établissement. Elle centralise les élèves, le personnel/enseignants et les participants aux formations, avec une lecture rapide des indicateurs et un historique filtrable.

## Architecture
- **Frontend** : React JSX + Vite, interface responsive mono-page avec vues Tableau de bord, Présences, Élèves, Personnel, Formations et Rapports.
- **Backend** : Express JS, routes REST `/api/health`, `/api/attendance`, `/api/entities` et `/api/auth/login`.
- **Base de données** : MySQL via `mysql2`, schéma fourni dans `server/schema.sql`; la connexion utilise `DATABASE_URL` ou les variables `MYSQL_*`.
- **Développement** : Vite sur le port 3000 et API Express sur le port 3001, avec proxy `/api`.

## Design choisi
- **Mouvements envisagés** : Swiss dashboard fonctionnel (0,06), editorial institutionnel (0,08), dark command center (0,04). Choix : **dark command center**.
- **Principes** : hiérarchie très lisible, contraste maîtrisé, densité utile, actions visibles sans surcharge.
- **Philosophie couleur** : bleu nuit et graphite pour la fiabilité, cyan pour l’action et la donnée en cours, vert/ambre/rouge réservés aux statuts de présence.
- **Paradigme de mise en page** : rail latéral compact + espace de travail large, cartes asymétriques et zones de données alignées sur une ligne de lecture.
- **Éléments signature** : monogramme PH dans un carré cyan, halo discret autour des indicateurs, pastilles de statut en forme de pilule.
- **Interaction** : les filtres modifient immédiatement les listes; les actions affichent une confirmation légère; les tableaux privilégient le balayage visuel.
- **Animation** : apparition douce des cartes, barres qui se déploient au chargement, transitions de 180–240 ms, sans mouvement décoratif permanent.
- **Typographie** : Inter pour les données et titres, avec une hiérarchie 12/14/16/24/32 px et des chiffres semi-bold.
- **Voix de marque** : directe, rassurante, orientée action. Exemples : « La journée est sous contrôle. » et « Pointer une présence en quelques secondes. »
- **Essence** : le cockpit de présence simple et fiable pour les établissements; personnalité : précis, calme, opérationnel.

## Structure principale
```text
D:\Hasina
├── src/main.jsx          # interface React et état des vues
├── src/styles.css        # système visuel PresenceHub
├── server/index.js       # API Express et branchement MySQL
├── server/schema.sql     # tables users, entities, attendance
├── public/manus-routes.json
├── package.json
├── vite.config.js
└── .env.example
```

## Données et rôles
Les rôles `admin` et `user` sont prévus dans le schéma. Les présences utilisent les statuts `present`, `late`, `absent` et `excused`, avec une date, une entité et une note optionnelle. L’interface démarre avec des données de démonstration pour rester exploitable immédiatement, même avant la configuration MySQL.
