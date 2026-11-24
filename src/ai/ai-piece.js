import { state } from '../core/state.js';
import { addAIDef } from './ai-library.js';
import { api, key, model, needKey } from './settings.js';
import { $ } from '../core/utils.js';
import { addPiece } from '../editor/pieces.js';
import { knockout } from '../editor/white-bg.js';
import { refreshCounts } from '../library/loader.js';
import { renderPanel } from '../library/palettes.js';

export function init() {
  /* ---------- AI piece ---------- */
  $('#btnGen').addEventListener('click', async () => {
    const text = $('#genPrompt').value.trim(),
      st = $('#genStatus');
    if (!text) {
      $('#genPrompt').focus();
      st.className = 'status err';
      st.textContent = 'Décrivez la pièce à créer.';
      return;
    }
    if (needKey()) return;
    const btn = $('#btnGen');
    btn.disabled = true;
    st.className = 'status';
    st.textContent = 'Création en cours, 20 à 60 secondes…';
    try {
      const url = await api('images/generations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key() },
        body: JSON.stringify({
          model: model(),
          size: '1024x1024',
          quality: 'medium',
          n: 1,
          prompt: `A single decorative piece to attach to a garment: ${text}. Realistic product shot of one isolated object (embroidered patch, enamel pin or brooch as appropriate), front view, centered, filling most of the frame, flat even lighting, on a pure white background, no shadow, no other objects.`,
        }),
      });
      const cut = await knockout(url);
      const def = {
        id: 'parts-' + ++state.uid,
        name: text.length > 40 ? text.slice(0, 40) + '…' : text,
        src: cut,
        dw: 0.14,
        cat: 'parts',
        group: 'Créées avec l’IA',
      };
      def.prompt = text;
      await addAIDef(def);
      state.lib.parts.push(def);
      renderPanel('parts');
      refreshCounts();
      if (state.cur) addPiece(def, 0.5, 0.42);
      st.textContent =
        (state.cur ? 'Pièce créée et posée sur le vêtement' : 'Pièce créée') +
        (state.aiSaved
          ? ', et mémorisée dans « Créées avec l’IA ».'
          : '. Ce navigateur ne permet pas de la mémoriser : téléchargez-la pour la garder.');
      $('#genPrompt').value = '';
    } catch (err) {
      st.className = 'status err';
      st.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });
}
