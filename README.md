# Encore · L’atelier

Application web de personnalisation de vêtements. La cliente ou la boutique pose des patchs, des broches et des broderies sur la photo d’un vêtement, obtient une fourchette de prix et valide un projet ; l’atelier l’attribue ensuite à un artisan. L’IA (OpenAI) sert à l’essayage, à la création de pièces, à l’analyse et à la mise au propre des photos.

Front-end en **JavaScript natif (modules ES) + Vite**, sans framework. Back-end **Supabase** : Postgres, authentification, stockage des images et une Edge Function qui appelle OpenAI avec la clé du serveur.

## Démarrer

```bash
npm install
cp .env.example .env   # puis renseignez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY
npm run dev            # http://localhost:5173
npm run build          # build statique dans dist/
```

La mise en place de Supabase (base, stockage, fonction OpenAI, premier compte atelier) est décrite dans [`docs/BACKEND.md`](docs/BACKEND.md). Pour Bolt, le prompt est dans [`docs/BOLT_PROMPT.md`](docs/BOLT_PROMPT.md).

## Deux modes

| | Avec Supabase | Local (sans `.env`) |
|---|---|---|
| Comptes | Connexion par e-mail et mot de passe ; rôle `staff` (atelier) ou `client` | Aucun : vous êtes l’atelier |
| Catalogue (vêtements, pièces, broches) | Table `designs`, images dans le bucket `catalog` | IndexedDB du navigateur |
| Boutique et référentiel | Table `settings` | IndexedDB du navigateur |
| Mon dressing, pièces IA, projets | Table `records` (par compte), images dans le bucket `private` | IndexedDB du navigateur |
| OpenAI | Edge Function `openai`, la clé reste sur le serveur | Clé saisie dans les réglages |

Le mode local sert au développement et aux démonstrations ; en production, utilisez Supabase.

## Administration

Le bouton **Administration** de la barre d’outils (comptes atelier uniquement) ouvre la gestion du catalogue :

- **Ajouter des images** : choisissez le type (pièces, broches, vêtements) et la section, puis sélectionnez une ou plusieurs images. Elles sont envoyées dans le stockage et enregistrées en base aussitôt.
- Chaque modification (nom, prix, stock, technique, univers, zones, composition, masquer, supprimer, modification groupée) est **enregistrée automatiquement** ; l’état s’affiche en bas de la fenêtre (« Enregistrement… », « Enregistré »).
- Les onglets Matières, Techniques, Univers et règles, Artisans, Boutique et tarifs sont enregistrés de la même façon.
- **Importer** accepte une sauvegarde JSON (y compris un ancien `encore-config.json` exporté avec ses images) ; **Exporter en JSON** produit une sauvegarde complète.

Les caractéristiques d’un vêtement de la boutique (matières, doublure, boutons, étalonnage) saisies par l’atelier sont enregistrées avec ce vêtement.

## Structure

```
index.html              Structure HTML (barre d’outils, panneaux, fenêtres)
src/
  main.js               Point d’entrée : démarre le back-end (connexion), appelle les init() dans l’ordre, charge le catalogue
  services/             ⚠ Seule frontière avec l’extérieur
    backend.js            API de données commune aux deux modes (records, catalog, settings, openaiFetch)
    remote.js             Implémentation Supabase
    local-db.js           Implémentation IndexedDB (mode local)
    env.js, blobs.js      Configuration, utilitaires binaires
  app/                  Écran de connexion, compte, adaptateurs du parcours guidé
  library/              Chargement du catalogue depuis la base, palettes latérales
  config/               Administration (bibliothèque, matières, techniques, univers, artisans, tarifs) ; persist.js enregistre en base
  editor/               Pose des pièces, zoom, contour du vêtement, rendu réaliste
  ai/                   Essayage, création de pièces, réglages IA
  garment/              Caractéristiques du vêtement, analyse et mise au propre des photos
  montage/              Enregistrer / ouvrir un montage (.encore.json)
  commerce/             Prix, étalonnage, récapitulatif, fiche de pose, envoi
  domain/               Règles métier pures : référentiel, fiche pièce, fourchette de prix, contrôles
  project/              Accidents, fiche pièce, projet en 4 étapes, liste des projets
  dressing/             « Mon dressing »
  embroidery/           Broderie texte
  guide/                Parcours guidé
  i18n/                 Bilingue français / anglais
  ui/                   Notifications, menus, thème
  styles/               CSS découpé par zone, importé dans l’ordre par index.css
supabase/
  migrations/001_init.sql   Tables, rôles, règles d’accès (RLS), buckets
  functions/openai/         Edge Function qui relaie les appels OpenAI
docs/
  ARCHITECTURE.md       Conventions du code
  BACKEND.md            Mise en place de Supabase et modèle de données
  BOLT_PROMPT.md        Prompt prêt à coller dans Bolt
```

Lisez [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) avant de modifier le code.
