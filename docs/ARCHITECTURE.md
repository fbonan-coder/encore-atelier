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

## Parcours client : envoi, sauvegarde, annulation

« Envoyer ma création » ouvre l’assistant de projet (`src/project/project.js`) : prix, questions (seulement pour un vêtement du client, voir `isOwn`), contrôles, coordonnées. `createProject()` enregistre le projet dans `records` ; avec Supabase il n’y a rien d’autre à envoyer (l’e-mail de `send.js` ne sert qu’en mode local). `g.sent` évite les doublons : le même montage ne part qu’une fois, un montage modifié reçoit une nouvelle référence. Le client suit ses envois dans « Mes projets » (`projects-list.js`) ; l’atelier voit le nombre de nouveaux projets sur l’icône et dans « À faire ».

`src/montage/draft.js` garde automatiquement ce qui est posé sur chaque vêtement (IndexedDB, magasin `drafts`, 60 jours, par compte) et le remet à l’ouverture. `src/editor/history.js` gère Annuler / Rétablir. Les deux sont appelés par `sync()` : toute modification du montage doit se terminer par `sync()`.

Un invité n’a pas d’analyse IA à l’ajout d’une photo : un compte n’est demandé que pour envoyer un projet ou pour une action IA qu’il déclenche lui-même.

## Administration : rubriques et « À faire »

L’administration est rangée en cinq rubriques (`.cfg-rubs`) : **À faire**, **Catalogue** (pièces et vêtements, matières, inspirations), **Savoir-faire** (techniques, fils et broderie, emplacements, artisans), **Prix et règles** (boutique et tarifs, univers et exclusions) et **Réglages** (intelligence artificielle, mots interdits, sauvegarde). Chaque onglet de `.cfg-tabs` porte sa rubrique (`data-rub`) ; `src/config/home.js` n’affiche que les onglets de la rubrique choisie et retient le dernier onglet ouvert de chacune. Pour ouvrir un onglet depuis le code : `goTab('ia')`, ou `goTab('cat', 'noprice')` avec un filtre du catalogue. « À faire » (`renderHome`) recalcule à chaque ouverture ce qui manque : pièces non validées, sans prix, sans univers, matières sans coût, techniques sans artisan ou sans photo d’inspiration, coordonnées de la boutique, clé OpenAI. Chaque ligne ouvre l’onglet concerné, filtré. La première ouverture de la session arrive sur « À faire » s’il y a quelque chose à faire. Importer et exporter la configuration sont dans *Réglages → Sauvegarde*.

## Fiches Techniques et Matières

`src/config/sheets.js` remplace les tableaux par une liste et une fiche (`sheets()` : `row` pour la ligne, `form` pour la fiche, `set` pour l’écriture). Les unités sont celles de l’atelier : la fiche affiche des minutes pour 10 cm ou 10 cm², le référentiel garde `perCm` et `perCm2`. Le code d’une technique n’est plus modifiable (les pièces s’y réfèrent) ; les techniques de base (`CORE`) et ce qui est utilisé par une pièce ne se suppriment pas. Les blocs `data-part` sont rafraîchis après une saisie sans reconstruire la fiche.

## Emplacements sur la silhouette

`src/config/places.js` affiche les emplacements comme des points numérotés sur un dessin (hauts, pantalons, jupes, robes ou sacs ; devant ou dos). Le dessin remplit exactement sa boîte : `fx` et `fy` sont donc les mêmes fractions que celles appliquées à la boîte du vêtement par `empXY()`. Déplacer « Poche gauche » déplace « Poche droite » en miroir (jumeau trouvé par le nom), sauf si la case est décochée.

## Pièces et vêtements

`src/config/pieces-admin.js` affiche le catalogue en vignettes (`#cfgRows`), groupées par sorte et par section, avec une fiche à droite (`#cfgSheet`). Le filtre actif reste la valeur de `#cfgFilter` (masqué), pilotée par les boutons ou par `goTab('cat', filtre)`. « Visibilité » réunit `hidden` et `info.valide`. Les cases des vignettes alimentent la modification groupée (`applyBulk`).

## Rôles

Avec Supabase, `backend.role` vaut `staff` (atelier) ou `client`. `isClient()` (`commerce/catalogue.js`) est vrai pour un compte client ; l’atelier peut prévisualiser le mode client avec `#client` dans l’adresse. Les éléments de classe `staff` sont masqués en mode client. Les règles d’accès réelles sont dans la base (RLS) : masquer un bouton n’est qu’un confort.

## Après chaque modification de la scène

`sync()` (dans `editor/dock.js`) met à jour le compteur, le dock, l’aperçu réaliste, puis `v1Sync()` (dans `project/ui-common.js`) : zone de la pièce, estimation, pastille « Contrôle », accidents. Appelez `sync()` après toute action qui modifie `state.pieces` ou le vêtement.

## Parcours guidé

`src/guide/guide.js` enchaîne des fonctions existantes (Mon dressing, accidents, suggestions, filtre d’univers, projet) en cinq étapes : votre pièce, votre envie, réparation, personnalisation, proposition. À l’étape Personnalisation, le client choisit d’abord la technique (broderie de texte, motif brodé, patch, broche) ; l’univers n’est plus qu’un filtre facultatif. Il est actif par défaut ; « Mode libre » rend tous les outils de l’atelier et le choix est mémorisé (`prefs` clé `guided`). Le code du parcours ne lit l’application qu’à travers l’adaptateur passé à `createGuide()`. `guideSync()` est appelé par `v1Sync()` pour mettre à jour la barre d’étapes.

## Emplacements

`src/domain/emplacements.js` gère les emplacements nommés (Poitrine gauche, Manche droite, Col, Boutonnière, Poches, Jambes, Dos…), définis dans *Administration → Emplacements* (`state.REF.emplacements`) : type de vêtement (hauts, bas, tous), face (devant, dos), position en % de la boîte du vêtement, surface (zone de prix et zones autorisées) et exécution de la broderie (main ou machine). L’emplacement d’une pièce est déduit de sa position (`spotOf` : le plus proche, s’il est assez près) ; `zoneOf` en tire la surface, `execOf` la broderie à la main ou à la machine (temps × `coefMain`, délai + `delaiMain`). Le dos n’est proposé que si la photo montre aussi le dos. Toucher une pièce de la bibliothèque la pose sur le premier emplacement libre autorisé (`freeSpot`).

## Broderie texte et motifs

`src/embroidery/embroidery.js` ajoute deux genres d’éléments brodés. **Motif** : une pièce du catalogue dont la technique est « Broderie » (elle n’apparaît alors plus dans l’onglet Pièces), teintée dans un fil Encore ou gardée dans ses couleurs, à une largeur en cm ; réglages dans `def.info.motif`. Les fils proposés viennent de *Administration → Broderie* (`state.REF.fils`, par technique) ; les mots et symboles interdits (`settings.motsInterdits`, `forbiddenIn`) bloquent l’ajout d’un texte et sont aussi contrôlés dans `rules.js`. **Texte** : un texte brodé. Le texte est dessiné au passé plat sur un canvas puis posé comme une pièce ordinaire (`cat: 'parts'`, technique `broderie`). Ses réglages (texte, police, hauteur des majuscules en cm, fil DMC, emplacement) sont dans `def.info.txt` : un montage rouvert garde la broderie modifiable. La hauteur en cm utilise l’étalonnage du vêtement, ou une estimation (vêtement d’environ 65 cm) s’il n’est pas étalonné. Chaque texte brodé ajoute un point « à vérifier » au contrôle : Encore relit le texte avant la réalisation. Les polices Dancing Script et Graduate viennent de Google Fonts ; Arial, Times New Roman et Courier New sont celles du système.

## Forme libre

`src/embroidery/draw.js` (`createDraw`) ouvre une feuille de dessin (doigt ou souris) : trait fin, moyen, épais, ou forme pleine (le tracé est fermé et rempli). « Utiliser cette forme » recadre le dessin et renvoie une silhouette PNG. Dans l’onglet Motif, le bouton « Dessiner ma forme » l’enregistre comme motif « Forme libre » (groupe « Vos formes », référence `MOT-LIBRE`), brodé au fil ou perlé comme les autres motifs. L’image est gardée dans l’élément (`info.motif.shape` ou `info.perle.shape`), donc un montage rouvert retrouve la forme.

## Mode invité

Sans compte, `backend.guest` est vrai : le catalogue est lu en ligne, les données personnelles (`records`) restent dans IndexedDB. `requireAccount(raison)` demande un compte (avec « Plus tard ») avant l’envoi d’un projet et avant tout appel à l’IA ; après connexion, les données locales sont copiées dans le compte. Voir `docs/BACKEND.md`.

## Déclinaisons d’inspirations

Dans *Administration → Inspirations*, « Décliner en pièces » envoie la photo à l’IA (édition d’image, deux résultats) et ajoute deux pièces de la technique de l’inspiration dans le catalogue, section « Déclinaisons », non validées et sans univers : l’atelier les relit, les nomme et les valide avant qu’elles soient proposées.

## Rendu réaliste

`src/editor/realistic.js` pose chaque élément selon sa matière (`LOOKS`) : perles (peu assombries par les plis, sans grain du tissu, ombre de la hauteur d’une perle), fil, patch, broche. Sur un vêtement sombre, l’assombrissement est réduit (`maps.k`) : ses zones claires et foncées sont surtout des reflets. L’aperçu est calculé à la taille affichée, zoom compris, même si la photo est petite. `beads()` (`src/embroidery/stitches.js`) place un rang de perles sur le contour puis remplit l’intérieur ; si son dessin change, augmenter `BEADS_V` : les créations enregistrées sont redessinées à l’ouverture (`emb.refresh`).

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

## Perles, réparation visible, tailles

Le panneau Broderie a trois onglets : **Texte**, **Motif** et **Réparation**. Un motif (pièce du catalogue de technique Broderie ou Perlage) se réalise au choix « Brodé au fil » (mode interne `motif`) ou « Perlé » (mode `perle`). Le dessin des perles et des réparations est dans `src/embroidery/stitches.js` : `beads()` remplit la silhouette d’une forme du catalogue (technique Broderie ou Perlage) avec des perles ou sequins des **Matières** (famille perle ou sequin), à leur taille réelle, d’une couleur ou en dégradé entre deux références, et compte les perles (composition proportionnelle à la surface) ; `mending()` dessine sashiko (lignes, croix, vagues), boro ou reprisage tissé, sur un tissu de fond facultatif. Points et tissus sont dans le référentiel (`points`, `tissus`) ; la technique *Tissage / reprisage* est ajoutée aux référentiels existants (`refVersion` 2). Depuis l’étape Réparer du parcours, « Réparation visible » pose la réparation sur l’accident.

Tailles : chaque technique a une taille min et max (cm, plus grand côté) ; un texte a une hauteur de lettres min et max (`texteHMin`, `texteHMax`) ; chaque emplacement a une largeur max (`maxw`). Le client peut saisir une taille libre, ramenée dans ces limites ; un élément trop large pour son emplacement ne peut pas être ajouté, et `rules.js` le signale. Les matières ont une image et des dimensions (largeur, hauteur, épaisseur en mm) : la largeur sert de diamètre aux perles.

Formes perlées par défaut : onze silhouettes livrées dans `public/seed/perlage` (cœur, étoile, éclair, lune, soleil, fleur, feuille, papillon, goutte, œil, losange). `config/seed-defaults.js` les ajoute au catalogue (technique Perlage, section « Motifs ») la première fois que l’atelier ouvre un catalogue sans forme perlée, une seule fois (`settings.seeds.perlage`) ; *Administration → Broderie → Ajouter les formes perlées par défaut* remet celles qui manquent. Le référentiel version 3 ajoute aussi des perles et sequins de couleur (blanc nacré, or, argent, rouge, bleu roi, sequins argent et noir).

## Photo du dos

`src/garment/back.js` : la photo du dos, facultative, est mise à côté de celle du devant dans une seule image (devant à sa taille, dos à la même hauteur). Les éléments posés, les accidents et l’étalonnage sont recalés ; la séparation est gardée dans `details(g).dos`. Les emplacements « Dos » utilisent la moitié droite ; le sélecteur Devant / Dos / Les deux zoome sur une moitié. Retirer le dos recadre l’image et retire ce qui était posé dessus.

## Le champ des possibles

`src/guide/inspirations.js` : photos de réalisations ajoutées dans *Administration → Inspirations*, chacune avec une technique et une légende (`state.REF.inspirations`, images réduites). Le choix de la technique du parcours guidé les montre, sur chaque carte et dans une galerie.

## Téléphone

`src/styles/30-mobile.css` (jusqu’à 760 px) simplifie l’atelier : outils masqués pendant le parcours guidé, vêtement à la largeur de l’écran, et barre fixe en bas pour l’élément sélectionné (emplacement, plus petit / plus grand, retirer). Au doigt, on ne glisse plus les pièces : on les touche, elles se posent sur un emplacement et le vêtement revient à l’écran (`addAtSpot` dans `library/palettes.js`).
