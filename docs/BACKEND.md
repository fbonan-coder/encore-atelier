# Back-end Supabase

Le back-end tient en deux fichiers : `supabase/migrations/001_init.sql` (base, règles d’accès, stockage) et `supabase/functions/openai/index.ts` (appels OpenAI). Le front-end n’y accède qu’à travers `src/services/`.

## 1. Mise en place

1. Créez un projet sur [supabase.com](https://supabase.com) (ou laissez Bolt le créer, voir `BOLT_PROMPT.md`).
2. **Base** : collez le contenu de `supabase/migrations/001_init.sql` dans *SQL Editor* puis exécutez-le (ou `supabase db push` avec la CLI). Le script peut être relancé sans risque.
3. **Fonction OpenAI** :
   ```bash
   supabase functions deploy openai
   supabase secrets set OPENAI_API_KEY=sk-...
   ```
4. **Variables du front-end** (`.env`, ou *Environment variables* dans Bolt / chez l’hébergeur) :
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
5. **Authentification** : *Authentication → Providers → Email* doit être activé. Si « Confirm email » est actif, chaque compte confirme son adresse avant sa première connexion ; pour des essais, vous pouvez le désactiver.
6. **Premier compte atelier** : le tout premier compte créé reçoit automatiquement le rôle `staff`. Les suivants sont `client`. Créez donc votre compte dès la mise en ligne, avant de communiquer l’adresse. Pour promouvoir un autre compte :
   ```sql
   update public.profiles set role = 'staff' where email = 'prenom@boutique.fr';
   ```

## 2. Modèle de données

| Table | Contenu | Lecture | Écriture |
|---|---|---|---|
| `profiles` | Un profil par compte : `email`, `role` (`staff` ou `client`) | soi-même, atelier | atelier (rôles) |
| `designs` | Catalogue : vêtements (`kind = 'garments'`), pièces (`parts`), broches (`pins`) | tout compte connecté | atelier |
| `settings` | `shop` (coordonnées, tarifs par défaut, devise) et `referential` (matières, techniques, univers, règles, artisans, paramètres de prix) | tout compte connecté | atelier |
| `records` | Données de chaque compte : `store = 'dressing'` (ses vêtements), `'aiPieces'` (pièces créées avec l’IA), `'projects'` (projets validés) | propriétaire ; l’atelier lit tous les projets | propriétaire ; l’atelier met à jour les projets |

### `designs`

| Colonne | Rôle |
|---|---|
| `kind` | `garments`, `parts` ou `pins` |
| `name`, `section` | Nom affiché et section des palettes (« Nature / Fleurs ») |
| `hidden` | Masqué dans l’atelier mais conservé |
| `cut` | Image détourée sur fond blanc par l’atelier |
| `image_path` | Chemin de l’image dans le bucket `catalog` |
| `info` (jsonb) | `reference`, `prix`, `stock`, `pose`, `delai`, `largeur`, `description`, `nom_en`, `technique`, `univers`, `zones`, `valide`, `compo`… |
| `details` (jsonb) | Vêtements : composition, doublure, fermeture, boutons, poches, marque, taille, état, étalonnage |
| `w`, `h` | Vêtements : taille de la photo en pixels |

### `records`

`data` contient l’objet JSON que l’application manipule (le même qu’en mode local). Les images qu’il contient (fichiers et grandes data URL) sont envoyées dans le bucket `private` sous `<id du compte>/<store>/<empreinte sha-256>.<ext>`, et remplacées dans le JSON par `{ "$file": "<chemin>" }`. Les fichiers identiques ne sont envoyés qu’une fois.

## 3. Stockage

| Bucket | Public | Contenu |
|---|---|---|
| `catalog` | oui | Images du catalogue, `<kind>/<sha-256>.<ext>`. Lecture publique, écriture réservée à l’atelier. |
| `private` | non | Photos et images des comptes, rangées par identifiant de compte. Chacun lit et écrit son dossier ; l’atelier lit tout (pour les projets). |

Les images sont téléchargées puis affichées depuis une URL locale (`blob:`) : le canvas n’est jamais « contaminé » et l’export des montages reste possible.

## 4. OpenAI

L’Edge Function `openai` reçoit `POST /functions/v1/openai/<chemin>` et le relaie vers `https://api.openai.com/v1/<chemin>` avec la clé du serveur. Elle refuse les appels sans session valide et n’accepte que trois chemins :

- `images/edits` : essayage sur mannequin, mise au propre des photos ;
- `images/generations` : création de pièces ;
- `chat/completions` : analyse de la photo (caractéristiques du vêtement).

Le corps est transmis tel quel (JSON ou multipart). Côté front, `openaiFetch()` dans `src/services/backend.js` choisit la fonction ou l’appel direct (mode local).

## 5. Contrat du front-end (`src/services/backend.js`)

```js
records.all(store) / records.put(rec, store) / records.del(id, store)   // 'dressing' | 'aiPieces' | 'projects'
catalog.list()                    // [{ id, kind, name, section, hidden, cut, info, details, w, h, image: Blob }]
catalog.save(row, imageBlob?)     // insère (sans id) ou met à jour ; renvoie la ligne avec son id
catalog.remove(id)
settings.get(key)                 // synchrone, préchargé au démarrage
settings.set(key, value)
openaiFetch(path, options)        // même usage que fetch('https://api.openai.com/v1/' + path, options)
```

L’administration modifie les objets du catalogue en mémoire comme avant ; `src/config/persist.js` compare chaque article à sa dernière version enregistrée et n’écrit que les différences (ajouts avec envoi de l’image, champs modifiés, image détourée, suppressions, coordonnées de la boutique).

## 6. Reprendre un ancien catalogue (dossier)

Dans l’ancienne version à dossier, ouvrez le répertoire, puis *Configuration → Exporter en JSON* en cochant **Inclure les images**. Dans la nouvelle version, *Administration → Importer* ce fichier : tous les articles, la boutique et le référentiel sont créés en base.

## 7. Pistes suivantes

- Recalculer la fourchette de prix côté serveur à la validation d’un projet (`src/domain/estimate.js` et `rules.js` sont des fonctions pures, faciles à porter dans une Edge Function) et décrémenter le stock.
- Quota quotidien d’appels OpenAI par compte (table `ai_usage` alimentée par la fonction `openai`).
- E-mails à la validation d’un projet et aux changements de statut.
- Espace artisan (rôle `artisan`, accès aux seuls projets attribués).
