# Prompt pour Bolt

Importez le projet dans Bolt (glissez le dossier ou le zip), puis collez les blocs ci-dessous **un par un**, en vérifiant l’application entre deux.

---

## 1. Contexte (à coller en premier)

```
Ce projet est « Encore · L’atelier », une application web de personnalisation de vêtements
(JavaScript natif en modules ES + Vite, sans framework). Lis d’abord README.md,
docs/ARCHITECTURE.md et docs/BACKEND.md.

Règles impératives :
- Ne convertis PAS le front en React ou dans un autre framework, ne réécris pas les modules existants.
  Modifie seulement ce qui est nécessaire, en respectant docs/ARCHITECTURE.md.
- Le back-end est déjà écrit : supabase/migrations/001_init.sql, 20261223150000_securite.sql et supabase/functions/openai/index.ts.
  Ne change pas le schéma sans raison ; tout accès aux données passe par src/services/backend.js.
- La clé OpenAI ne doit jamais être envoyée au navigateur.
- L’interface est en français, en vouvoyant l’utilisateur ; tout nouveau texte a sa traduction dans
  src/i18n/en.js (clé = texte français exact, nombres → {n}, noms entre « » → «{q}»).
```

## 2. Brancher Supabase

```
Connecte ce projet à Supabase (intégration Supabase de Bolt).
1. Exécute supabase/migrations/001_init.sql puis supabase/migrations/20261223150000_securite.sql sur la base.
2. Déploie l’Edge Function supabase/functions/openai et ajoute le secret OPENAI_API_KEY
   (je te donnerai la clé).
3. Renseigne VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans les variables d’environnement.
4. Vérifie dans Authentication que la connexion par e-mail et mot de passe est active.
Ne modifie pas le code du front-end pour cette étape.
```

Ensuite, ouvrez l’application, créez votre compte (le premier compte devient l’atelier), puis *Administration → Ajouter des images*.

## 3. (Facultatif) Reprendre l’ancien catalogue

```
J’importe une sauvegarde encore-config.json avec Administration → Importer.
Vérifie dans la table designs et le bucket catalog que les articles et leurs images sont bien créés.
```

## 4. Étapes suivantes possibles

```
Lis docs/BACKEND.md §7. Ajoute une Edge Function « validate-project » appelée par createProject
(src/project/project.js) : elle recalcule la fourchette avec la logique de src/domain/estimate.js et
les contrôles de src/domain/rules.js, refuse le projet s’il y a un point bloquant, enregistre
l’estimation serveur dans le projet et décrémente le stock des pièces utilisées (designs.info.stock).
```

## Mise à jour : sécurité et mode invité (si la base existe déjà)

```
1. Récupère la dernière version de la branche main depuis GitHub.
2. Exécute supabase/migrations/20261223150000_securite.sql sur la base Supabase, tel quel.
3. Redéploie la fonction supabase/functions/openai/index.ts, telle quelle.
4. Publie le site.
Ne modifie aucun fichier du projet et n’exécute pas d’autre migration.
```
