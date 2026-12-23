/* Entry point.
   1. start the backend (Supabase sign-in, or local IndexedDB) and preload the settings;
   2. each module's init() wires the DOM, in this order;
   3. load the catalogue from the database. */
import './styles/index.css';
import { init as init0 } from './core/utils.js';
import { init as init1 } from './core/dom.js';
import { init as init2 } from './library/loader.js';
import { init as init3 } from './library/palettes.js';
import { init as init4 } from './editor/view.js';
import { init as init5 } from './editor/dock.js';
import { init as init6 } from './ai/settings.js';
import { init as init7 } from './ai/tryon.js';
import { init as init8 } from './ai/ai-piece.js';
import { init as init9 } from './montage/montage.js';
import { init as init10 } from './commerce/catalogue.js';
import { init as init11 } from './commerce/calibration.js';
import { init as init12 } from './commerce/documents.js';
import { init as init13 } from './commerce/send.js';
import { init as init14 } from './config/config.js';
import { init as init15 } from './ui/menus.js';
import { init as init16 } from './dressing/dressing.js';
import { init as init17 } from './editor/mask.js';
import { init as init18 } from './editor/realistic.js';
import { init as init19 } from './ai/ai-library.js';
import { init as init20 } from './domain/referentiel.js';
import { init as init21 } from './project/ui-common.js';
import { init as init22 } from './project/damage.js';
import { init as init23 } from './garment/analyze.js';
import { init as init24 } from './project/project.js';
import { init as init25 } from './project/projects-list.js';
import { init as init26 } from './project/recap.js';
import { init as init27 } from './config/library-config.js';
import { init as init28 } from './config/tables.js';
import { init as init29 } from './i18n/i18n.js';
import { init as init30 } from './ui/theme.js';
import { init as init31 } from './app/boot.js';
import { init as initPersist } from './config/persist.js';
import { init as initAccount } from './app/account.js';
import { init as initBack } from './garment/back.js';
import { init as initInsp } from './guide/inspirations.js';
import { init as initSeed } from './config/seed-defaults.js';
import { startBackend } from './services/backend.js';
import { authGate } from './app/auth.js';
import { init as initDraft, restoreDrafts } from './montage/draft.js';
import { init as initHistory } from './editor/history.js';
import { loadCatalog } from './library/loader.js';

(async () => {
  await startBackend(authGate);
  init0(); // core/utils.js
  init1(); // core/dom.js
  init2(); // library/loader.js
  init3(); // library/palettes.js
  init4(); // editor/view.js
  init5(); // editor/dock.js
  init6(); // ai/settings.js
  init7(); // ai/tryon.js
  init8(); // ai/ai-piece.js
  init9(); // montage/montage.js
  init10(); // commerce/catalogue.js
  init11(); // commerce/calibration.js
  init12(); // commerce/documents.js
  init13(); // commerce/send.js
  init14(); // config/config.js
  init15(); // ui/menus.js
  init16(); // dressing/dressing.js
  init17(); // editor/mask.js
  init18(); // editor/realistic.js
  init19(); // ai/ai-library.js
  init20(); // domain/referentiel.js
  init21(); // project/ui-common.js
  init22(); // project/damage.js
  init23(); // garment/analyze.js
  init24(); // project/project.js
  init25(); // project/projects-list.js
  init26(); // project/recap.js
  init27(); // config/library-config.js
  init28(); // config/tables.js
  init29(); // i18n/i18n.js
  init30(); // ui/theme.js
  init31(); // app/boot.js
  initBack();
  initInsp();
  initSeed();
  initPersist();
  initAccount();
  initDraft();
  initHistory();
  await loadCatalog();
  await restoreDrafts();
})();
