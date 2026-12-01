# PresenceHub

PresenceHub est une application de gestion des présences pour les élèves, les personnels et enseignants, ainsi que les participants aux formations. L’interface est construite avec React et Vite; l’API Express utilise Prisma ORM avec MySQL.

## Démarrage

```bash
npm install
npm run dev
```

L’interface est servie par Vite sur `http://127.0.0.1:3000` et l’API Express écoute sur `http://127.0.0.1:3001`.
Pour lancer l’interface avec une API sur un autre port en développement, définir `API_PROXY_TARGET` (par exemple `http://127.0.0.1:3201`).

## Base de données MySQL / Prisma

Copier `.env.example` vers `.env`, configurer `DATABASE_URL` et créer la base MySQL `presencehub`. La variable doit être une URL MySQL, par exemple `mysql://utilisateur:motdepasse@localhost:3306/presencehub`. Installer les dépendances, puis synchroniser le schéma Prisma et démarrer l’application :

```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```

Le schéma de référence est [prisma/schema.prisma](./prisma/schema.prisma) et la configuration Prisma/seed est dans [prisma.config.ts](./prisma.config.ts). La commande `db:push` crée ou met à jour les tables Prisma; `db:seed` insère des données simulatives; le serveur crée le premier compte administrateur lors du démarrage, mais ne modifie pas automatiquement le schéma de production. `server/schema.sql` reste fourni comme variante de création SQL manuelle.

Sans configuration MySQL, l’application démarre en mode mémoire pour la démonstration. `NODE_ENV=test` force également ce mode, même si un `.env` MySQL est présent. Dans ce mode, les modifications ne sont pas conservées après le redémarrage.
Le fuseau horaire des séances est configurable avec `APP_TIMEZONE` (par défaut `Indian/Antananarivo`). Les scans QR sont acceptés uniquement le jour de la séance et après son heure de début.

## Comptes de démonstration

- Mode mémoire : `admin@presencehub.local` / `admin123` et `user@presencehub.local` / `user123`.
- Mode MySQL avec seed : le compte administrateur global utilise `ADMIN_EMAIL` et `ADMIN_PASSWORD` (valeurs par défaut ci-dessus); le compte utilisateur simulatif `user@presencehub.local` est affecté à l’établissement scolaire et utilise le mot de passe de `DEMO_USER_PASSWORD` (par défaut `user123`).

En mode MySQL, le premier démarrage crée l’administrateur configuré par `ADMIN_EMAIL` et `ADMIN_PASSWORD` s’il n’existe pas. Les utilisateurs et leur espace autorisé sont gérés depuis la page « Utilisateurs ». Les administrateurs voient et administrent tous les espaces; un compte utilisateur ne consulte que les données de l’espace qui lui est attribué.

L’application sépare les établissements scolaires (élèves, personnels et enseignants) des centres de formation (participants). L’administrateur peut créer plusieurs espaces depuis « Espaces de gestion » et les sélectionner dans la barre latérale; chaque espace possède ses propres groupes, fiches et présences. Le registre de présences et les rapports sont filtrés côté serveur selon l’espace sélectionné et les autorisations du compte. Le choix du thème clair ou sombre est disponible dans la barre supérieure et conservé dans le navigateur.
L’administrateur peut activer ou désactiver les séances, le pointage QR, les absences automatiques, les rapports, les justifications, les alertes et la planification récurrente dans « Fonctionnalités » pour chaque espace sélectionné. Le QR, les absences automatiques et les récurrences nécessitent les séances. Le pointage manuel et le répertoire restent disponibles.

## Données simulatives

Lancer `npm run db:seed` après `npm run db:push` pour créer un espace d’établissement et un espace de centre de formation, puis ajouter 19 entités (8 élèves, 5 personnels/enseignants et 6 participants), leurs classes/services/groupes, deux comptes, des badges QR individuels, des séances de démonstration et des pointages variés sur les sept derniers jours. Le seed rattache également les anciennes fiches et groupes non affectés à un espace selon leur catégorie. Il est réexécutable, ne supprime pas les autres données de la base, et conserve le mot de passe de l’administrateur existant.

Les espaces, groupes, fiches, utilisateurs et présences sont des données persistées via Prisma. Les élèves et le personnel ne peuvent être affectés qu’à un espace scolaire; les participants ne peuvent être affectés qu’à un centre de formation. Les groupes sont eux aussi rattachés à un seul espace. L’ancien champ `group_name` reste conservé pour ne pas perdre les données déjà saisies.

## Règles métier disponibles

- Les rôles `admin` et `user` se connectent par email et mot de passe; les mots de passe des comptes créés sont hachés. L’administrateur est global; chaque utilisateur est rattaché à un espace unique.
- Les API filtrent les fiches, groupes, pointages, historiques et indicateurs par espace côté serveur. Un utilisateur ne peut pas accéder à un autre espace en modifiant les paramètres de requête.
- L’administrateur gère les espaces, les classes/services/groupes et les comptes; les fiches sont affectées à un groupe du même espace et à une catégorie compatible.
- Les modules facultatifs (séances planifiées, badges QR, absences automatiques, rapports et exports) se règlent par espace; seules les actions de l’espace concerné sont affectées. Le pointage manuel reste toujours disponible.
- Une séance est planifiée par groupe et par date, avec une heure de début et un délai de tolérance configurable. Les transitions sont contrôlées (planifiée → ouverte → clôturée).
- Les badges QR contiennent des jetons aléatoires individuels, ne sont jamais inclus dans les listes d’entités et peuvent être renouvelés par un administrateur. Le scan nécessite un compte autorisé, une séance ouverte du bon groupe et le jour de la séance; le serveur détermine automatiquement le retard.
- Le pointage manuel reste disponible en secours et permet de corriger les résultats. À la clôture d’une séance, les membres actifs du groupe sans pointage sont enregistrés comme absents; les pointages existants sont conservés.
- Chaque pointage garde sa source (QR, manuel ou automatique), son heure de pointage et l’utilisateur opérateur lorsqu’il y en a un. La contrainte existante d’un pointage par personne et par date est conservée.
- Une absence peut recevoir un motif de justification soumis par un utilisateur de l’espace; l’administrateur l’approuve ou la rejette. Quand le module est activé, un utilisateur ne peut pas marquer directement une absence comme « excusé »; l’approbation administrative applique ce statut et conserve le motif.
- Les retards et absences déclenchent des alertes internes à PresenceHub pour les utilisateurs de l’espace et les administrateurs. Les alertes peuvent être consultées et marquées comme lues; aucun service email externe n’est requis.
- La planification récurrente génère les séances correspondant aux jours de semaine choisis sur une période maximale de 180 jours. Les dates déjà planifiées sont ignorées et le calendrier hebdomadaire affiche les séances créées.
- Le tableau de bord calcule les totaux du jour, les effectifs par catégorie, les non-pointés, une tendance sur sept jours et les derniers pointages. Le taux de présence exclut les absences excusées.
- L’historique se filtre par période, catégorie et statut, avec pagination. La période de recherche est limitée à 367 jours et les exports CSV respectent les filtres choisis.
- Le système protège le dernier compte administrateur contre une suppression ou une rétrogradation accidentelle.

## Routes API principales

Toutes les routes sauf `/api/health` et `/api/auth/login` nécessitent un jeton Bearer obtenu à la connexion. Les routes de modification des entités et des comptes sont réservées au rôle `admin`.

- `POST /api/auth/login`, `GET /api/auth/me`
- `GET/POST /api/workspaces`, `PATCH /api/workspaces/:id` (admin; le PATCH configure les sept modules optionnels de l’espace)
- `GET /api/groups?type=student&workspaceId=1`, `POST/PATCH/DELETE /api/groups` (admin pour les modifications)
- `GET/POST /api/entities`, `GET/PATCH/DELETE /api/entities/:id`
- `GET /api/entities/:id/badge`, `POST /api/entities/:id/badge/rotate` (admin pour renouveler)
- `GET/POST/PATCH/DELETE /api/users`, `PATCH/DELETE /api/users/:id` (admin)
- `GET/POST /api/attendance` pour le registre quotidien et les pointages
- `GET/POST /api/attendance/sessions`, `POST /api/attendance/sessions/:id/open`, `POST /api/attendance/sessions/:id/close`
- `POST /api/attendance/schedules` pour générer une série de séances récurrentes (période maximale : 180 jours)
- `POST /api/attendance/scan` pour le pointage QR d’une personne inscrite à une séance ouverte
- `GET /api/attendance/justifications`, `POST /api/attendance/:id/justifications`, `PATCH /api/attendance/justifications/:id`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`
- `GET /api/attendance/history?from=AAAA-MM-JJ&to=AAAA-MM-JJ&type=student&status=present&page=1&limit=50`
- `GET /api/dashboard?date=AAAA-MM-JJ`