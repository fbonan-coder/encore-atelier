import { state } from '../core/state.js';
import { download } from '../commerce/catalogue.js';
import { allDefs } from '../config/config.js';
import { DW, newId, slug } from '../core/utils.js';
import { DB } from '../dressing/dressing.js';
import { refreshCounts } from '../library/loader.js';
import { renderPanel } from '../library/palettes.js';
import { toDataURL } from '../montage/montage.js';
import { toast } from '../ui/toast.js';

/* ================= Pièces créées par l'IA ================= */
state.aiDefs = [];
state.aiSaved = true;
state.aiT = null;
export const AI_GROUP = 'Créées avec l’IA';
export function aiRecord(d) {
  return {
    id: d.dbId,
    name: d.name,
    src: d.src,
    cat: d.cat,
    group: d.group,
    info: d.info || null,
    hidden: !!d.hidden,
    cut: !!d.cut,
    prompt: d.prompt || '',
    added: d.added || Date.now(),
  };
}
export async function saveAI(d) {
  try {
    await DB.put(aiRecord(d), 'aiPieces');
    state.aiSaved = true;
  } catch (e) {
    state.aiSaved = false;
  }
}
export async function addAIDef(d) {
  d.ai = true;
  d.dbId = newId();
  d.added = Date.now();
  if (!/^data:/.test(d.src)) d.src = await toDataURL(d.src);
  state.aiDefs.push(d);
  await saveAI(d);
}
export function persistAI() {
  clearTimeout(state.aiT);
  state.aiT = setTimeout(async () => {
    const live = new Set(allDefs());
    for (const d of [...state.aiDefs]) {
      if (!live.has(d)) {
        state.aiDefs = state.aiDefs.filter(x => x !== d);
        try {
          await DB.del(d.dbId, 'aiPieces');
        } catch (e) {}
      } else {
        if (!/^data:/.test(d.src)) d.src = await toDataURL(d.src);
        await saveAI(d);
      }
    }
  }, 300);
}
export function aiToDef(r) {
  const cat = r.cat === 'pins' ? 'pins' : 'parts';
  return {
    id: cat + '-' + ++state.uid,
    name: r.name,
    src: r.src,
    dw: cat === 'pins' ? DW.pins : 0.14,
    cat,
    group: r.group ?? AI_GROUP,
    path: '',
    info: r.info || { nom: r.name },
    hidden: !!r.hidden,
    cut: !!r.cut,
    ai: true,
    dbId: r.id,
    prompt: r.prompt,
    added: r.added,
  };
}
export function reattachAI() {
  for (const d of state.aiDefs) {
    if (!state.lib[d.cat].includes(d)) state.lib[d.cat].push(d);
  }
}
export async function downloadDefs(list) {
  if (!list.length) return;
  for (const d of list) {
    download(slug(d.name) + '.png', await toDataURL(d.src));
    await new Promise(r => setTimeout(r, 300));
  }
  toast(
    list.length > 1
      ? `${list.length} pièces téléchargées en PNG : rangez-les dans pieces/ pour les intégrer au catalogue.`
      : `« ${list[0].name} » téléchargée en PNG.`,
  );
}

export function init() {
  (async () => {
    try {
      const recs = (await DB.all('aiPieces')).sort((a, b) => (a.added || 0) - (b.added || 0));
      for (const r of recs) state.aiDefs.push(aiToDef(r));
      if (recs.length) {
        reattachAI();
        renderPanel('parts');
        renderPanel('pins');
        refreshCounts();
      }
    } catch (e) {
      state.aiSaved = false;
    }
  })();
}
