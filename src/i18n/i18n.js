import { state } from '../core/state.js';
import { cfgRender } from '../config/library-config.js';
import { refreshLibraryUI } from '../config/tables.js';
import { $ } from '../core/utils.js';
import { renderProject } from '../project/project.js';
import { themeBtn } from '../ui/theme.js';
import { toast } from '../ui/toast.js';
import { EN, EN_RE } from './en.js';

/* ================= Bilingue FR / EN ================= */
export const I18N = EN;
export const I18N_RE = EN_RE.map(([a, b]) => [new RegExp(a), b]);
export const LOC = () => (state.LANG === 'en' ? 'en-GB' : 'fr-FR');
export function normKey(s) {
  const nums = [],
    qs = [];
  const k = s
    .replace(/«\s*([^»]*?)\s*»/g, (m, a) => {
      qs.push(a);
      return '«{q}»';
    })
    .replace(/\d+(?:[.,   ]\d+)*/g, m => {
      nums.push(m);
      return '{n}';
    });
  return { k, nums, qs };
}
export const enNum = n => n.replace(/[   ]/g, ',').replace(/,(\d{1,2})$/, '.$1');
export function tr(s) {
  if (state.LANG !== 'en' || s == null) return s;
  s = String(s);
  const core = s.trim();
  if (!core || !/[A-Za-zÀ-ÿ]/.test(core)) return s;
  const lead = s.slice(0, s.indexOf(core)),
    trail = s.slice(s.indexOf(core) + core.length);
  if (/\s\s|\n/.test(core)) return lead + tr(core.replace(/\s+/g, ' ')) + trail; // text wrapped in the HTML source
  let en = I18N[core];
  if (en != null) return lead + en + trail;
  const { k, nums, qs } = normKey(core);
  en = I18N[k];
  if (en != null) {
    let i = 0,
      j = 0;
    return lead + en.replace(/\{n\}/g, () => enNum(nums[i++] || '')).replace(/\{q\}/g, () => qs[j++] || '') + trail;
  }
  for (const [re, rep] of I18N_RE) {
    const m = core.match(re);
    if (m)
      return (
        lead +
        rep.replace(/\$(\d)/g, (x, i) => {
          const v = m[+i] || '';
          return /^[\d\s.,  ]+$/.test(v) ? enNum(v) : tr(v);
        }) +
        trail
      );
  }
  for (const sep of ['. ', ' · ', ' : ']) {
    if (core.includes(sep)) {
      const parts = core.split(sep);
      const L = parts.length - 1;
      const out = parts.map((p, i) => {
        if (!p) return p;
        const dot = sep === '. ' && i < L;
        const t = tr(p + (dot ? '.' : ''));
        return dot ? t.replace(/\.$/, '') : t;
      });
      if (out.some((o, i) => o !== parts[i])) return lead + out.join(sep === ' : ' ? ': ' : sep) + trail;
    }
  }
  return s;
}
export const TR_ATTRS = ['placeholder', 'title', 'aria-label'];
export function trText(n) {
  if (n.__en !== undefined && n.data === n.__en) return;
  const fr = n.data;
  const en = tr(fr);
  if (en !== fr) {
    n.__fr = fr;
    n.__en = en;
    n.data = en;
  }
}
export function trAttrs(el) {
  for (const a of TR_ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const v = el.getAttribute(a);
    if (el['__en_' + a] === v) continue;
    const en = tr(v);
    if (en !== v) {
      el['__fr_' + a] = v;
      el['__en_' + a] = en;
      el.setAttribute(a, en);
    }
  }
}
export function walk(root, fnT, fnE) {
  if (root.nodeType === 3) {
    fnT(root);
    return;
  }
  if (root.nodeType !== 1) return;
  if (root.tagName === 'TEXTAREA') {
    fnE(root);
    return;
  }
  if (/^(SCRIPT|STYLE)$/.test(root.tagName)) return;
  fnE(root);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: n =>
      n.nodeType === 3 && n.parentNode && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.tagName)
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  let n;
  while ((n = it.nextNode())) {
    if (n.nodeType === 3) fnT(n);
    else fnE(n);
  }
}
export const trTree = root => walk(root, trText, trAttrs);
export function untrTree(root) {
  walk(
    root,
    n => {
      if (n.__fr !== undefined && n.data === n.__en) {
        n.data = n.__fr;
      }
      delete n.__fr;
      delete n.__en;
    },
    el => {
      for (const a of TR_ATTRS) {
        if (el['__fr_' + a] !== undefined && el.getAttribute(a) === el['__en_' + a])
          el.setAttribute(a, el['__fr_' + a]);
        delete el['__fr_' + a];
        delete el['__en_' + a];
      }
    },
  );
}
export const i18nObs = new MutationObserver(muts => {
  if (state.LANG !== 'en') return;
  for (const m of muts) {
    if (m.type === 'childList') m.addedNodes.forEach(trTree);
    else if (m.type === 'characterData') trText(m.target);
    else if (m.type === 'attributes') trAttrs(m.target);
  }
});
export function trDoc(doc) {
  if (state.LANG !== 'en') return doc;
  const d = {
    ...doc,
    title: tr(doc.title),
    subtitle: tr(doc.subtitle),
    date: doc.date,
    side: (doc.side || []).map(([k, v]) => [tr(k), tr(v)]),
    columns: doc.columns.map(c => ({ ...c, h: tr(c.h) })),
    rows: doc.rows.map(r =>
      r.map(c => (typeof c === 'object' ? { ...c, t: tr(c.t), s: c.s && tr(c.s), warn: c.warn && tr(c.warn) } : tr(c))),
    ),
    totals: doc.totals && doc.totals.map(([k, v, s]) => [tr(k), v, s]),
    notes: doc.notes && doc.notes.map(tr),
  };
  return d;
}
export function setLang(l, { silent } = {}) {
  state.LANG = l === 'en' ? 'en' : 'fr';
  try {
    localStorage.setItem('encore.lang', state.LANG);
  } catch (e) {}
  document.documentElement.lang = state.LANG;
  $('#langLbl').textContent = state.LANG.toUpperCase();
  $('#btnLang .tip').textContent = state.LANG === 'en' ? 'Passer en français' : 'Passer en anglais';
  if (state.LANG === 'en') trTree(document.body);
  else untrTree(document.body);
  refreshLibraryUI();
  themeBtn();
  if (!$('#configModal').hidden) cfgRender();
  if (state.pr && !$('#projModal').hidden) renderProject();
  if (state.LANG === 'en') trTree(document.body);
  if (!silent) toast(state.LANG === 'en' ? 'English interface' : 'Interface en français');
}

export function init() {
  i18nObs.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: TR_ATTRS,
  });
  $('#btnLang').addEventListener('click', () => setLang(state.LANG === 'en' ? 'fr' : 'en'));
}
