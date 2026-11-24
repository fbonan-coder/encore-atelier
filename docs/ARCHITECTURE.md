# Architecture du front-end

## Principes

1. **Pas de framework.** Modules ES natifs, DOM manipulé directement. Le HTML de toutes les fenêtres est dans `index.html` ; les modules le récupèrent avec `$('#id')`.
2. **Un module = une responsabilité.** Chaque fichier commence par un commentaire qui la décrit.
3. **Deux temps par module.**
   - À l’import, un module ne fait que **déclarer** : fonctions, constantes, valeurs initiales de l’état.
   - Sa fonction `init()` **branche** le DOM (écouteurs d’événements, premier rendu). `src/main.js` démarre d’abord le back-end (`startBackend` : connexion, préchargement des réglages), appelle toutes les `init()` dans un ordre fixe, puis charge le catalogue (`loadCatalog`). Ne changez pas cet ordre sans raison.
   - Conséquence : une constante de haut niveau ne doit jamais appeler une fonction d’un autre module (les imports circulaires existent ; seuls `core/utils.js` et `core/state.js` n’importent rien d’autre).
4. **État partagé dans `core/state.js`.** Tout ce qui change pendant la session (vêtement courant `state.cur`, pièces posées `state.pieces`, sélection `state.sel`, bibliothèque `state.lib`, référentiel `state.REF`, boutique `state.shop`, langue `state.LANG`…) est une propriété de l’objet `state`. Le commentaire de chaque groupe indique le module qui l’initialise.
5. **Tout accès extérieur passe par `src/services/`.**
   - `backend.js` : l’API de données commune aux deux modes — `records` (dressing, pièces IA, projets), `catalog` (catalogue), `settings` (boutique, référentiel), `openaiFetch` (OpenAI), `startBackend`, `signOut`, `isStaff()`.
   - `remote.js` : implémentation Supabase (chargée seulement si `VITE_SUPABASE_URL` est défini) ; `local-db.js` : implémentation IndexedDB.
   - `dressing/dressing.js` expose `DB = records` pour les modules existants (`DB.all / put / del`).
   Aucun autre fichier ne doit appeler `fetch` vers une API ou `indexedDB`. `localStorage` ne sert qu’aux préférences de ce navigateur (thème, langue, largeur de colonne, onglet…).
6. **Règles métier pures dans `src/domain/`.** Fourchette de prix (`estimate.js`), contrôles du projet (`rules.js`), qualification de la pièce (`fiche.js`), référentiel (`referentiel.js`). Ces fonctions lisent l’état mais ne touchent pas au DOM : ce sont celles à reproduire côté serveur pour recalculer un prix de façon fiable.

## Enregistrement du catalogue

L’administration (`src/config/`) modifie les objets `state.lib` en mémoire et appelle `markDirty()` après chaque changement. `config/persist.js` programme alors un enregistrement : il compare chaque article à sa dernière version enregistrée (`d._snap`, `d._src`) et n’écrit que les différences. Un article enregistré a un `dbId` et `path = 'db:<id>'`. Les articles ajoutés pendant la session portent `_new` (filtre « Ajoutés récemment »). Les pièces IA (`d.ai`) restent personnelles et passent par `records`.

## Rôles

Avec Supabase, `backend.role` vaut `staff` (atelier) ou `client`. `isClient()` (`commerce/catalogue.js`) est vrai pour un compte client ; l’atelier peut prévisualiser le mode client avec `#client` dans l’adresse. Les éléments de classe `staff` sont masqués en mode client. Les règles d’accès réelles sont dans la base (RLS) : masquer un bouton n’est qu’un confort.

## Après chaque modification de la scène

`sync()` (dans `editor/dock.js`) met à jour le compteur, le dock, l’aperçu réaliste, puis `v1Sync()` (dans `project/ui-common.js`) : zone de la pièce, estimation, pastille « Contrôle », accidents. Appelez `sync()` après toute action qui modifie `state.pieces` ou le vêtement.

## Parcours guidé

`src/guide/guide.js` enchaîne des fonctions existantes (Mon dressing, accidents, suggestions, filtre d’univers, projet) en cinq étapes : votre pièce, votre envie, réparation, personnalisation, proposition. Il est actif par défaut ; « Mode libre » rend tous les outils de l’atelier et le choix est mémorisé (`prefs` clé `guided`). Le code du parcours ne lit l’application qu’à travers l’adaptateur passé à `createGuide()`. `guideSync()` est appelé par `v1Sync()` pour mettre à jour la barre d’étapes.

## Broderie texte

`src/embroidery/embroidery.js` ajoute un élément d’un nouveau genre : un texte brodé. Le texte est dessiné au passé plat sur un canvas puis posé comme une pièce ordinaire (`cat: 'parts'`, technique `broderie`). Ses réglages (texte, police, hauteur des majuscules en cm, fil DMC, emplacement) sont dans `def.info.txt` : un montage rouvert garde la broderie modifiable. La hauteur en cm utilise l’étalonnage du vêtement, ou une estimation (vêtement d’environ 65 cm) s’il n’est pas étalonné. Chaque texte brodé ajoute un point « à vérifier » au contrôle : Encore relit le texte avant la réalisation. Les polices Dancing Script et Graduate viennent de Google Fonts ; Arial, Times New Roman et Courier New sont celles du système.

## Direction artistique

`src/styles/16-direction-artistique-editoriale.css` est chargé en dernier : page blanche, encre noire, logotype Didone (Bodoni Moda), titres en Garamond (EB Garamond), libellés en capitales espacées, images et boutons à angles droits, filets fins entre les colonnes et court filet sous chaque titre. Il ne fait que redéfinir des variables et des styles : le retirer de `styles/index.css` rend l’ancien style.

## Traduction

L’interface est rédigée en français dans le HTML et le code. En anglais, `i18n/i18n.js` traduit le DOM à la volée (MutationObserver) à partir du dictionnaire `i18n/en.js` :

- clé = texte français exact ; les nombres deviennent `{n}` et les noms entre guillemets « » deviennent `«{q}»` ;
- les phrases composées sont découpées sur `. `, ` · ` et ` : ` ;
- `EN_RE` contient des expressions régulières pour les cas restants.

Pour un nouveau texte : écrivez-le en français, puis ajoutez sa traduction dans `en.js`. Les noms des designs viennent du catalogue (`info.nom_en`), pas du dictionnaire.

## Formats de fichiers

- **Montage** `.encore.json` : `{ app:'encore-atelier', version:2, garment:{…, src, mask, fiche, photos, damages}, images:[…], pieces:[{img, x, y, w, r, z, zone, var, repairs}], view, shop }`. Les images sont en data URL.
- **Sauvegarde** `encore-config.json` (Administration → Exporter / Importer) : `{ app:'encore-config', version:2, shop, ref, items:[{ id, cat, group, name, reference, prix, …, image }] }`.
