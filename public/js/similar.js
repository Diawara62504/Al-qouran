// Panneau des semblables : onglets Verset / Mot / Expression.
// Identiques d'abord, puis semblables, nuances surlignées mot à mot.

import {
  findSimilarVerses, findWordOccurrences, findPhraseOccurrences,
  lcs, normalizeArabic, wordsOf,
} from './logic.js';

function esc(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// Affiche un verset avec les mots communs en vert et les différences en jaune.
function highlightedVerse(verse, commonSet) {
  const displayWords = verse.text.split(' ');
  const normWords = verse.normWords;
  // Les mots affichés et normalisés peuvent différer en nombre (signes de pause) :
  // on surligne par position quand c'est possible, sinon texte simple.
  if (displayWords.length !== normWords.length) {
    return `<span class="ar-text">${esc(verse.text)}</span>`;
  }
  const html = displayWords
    .map((w, i) => (commonSet.has(i) ? `<mark class="common">${esc(w)}</mark>` : `<mark class="diff">${esc(w)}</mark>`))
    .join(' ');
  return `<span class="ar-text">${html}</span>`;
}

function verseMeta(verse, chapters, extra = '') {
  const ch = chapters[verse.s - 1];
  return `<div class="meta"><span class="ref">${ch.name} ${verse.s}:${verse.a} · page ${verse.page}</span>${extra}</div>`;
}

// Ouvre le panneau pour un mot touché dans le mushaf.
// ctx : { verses, chapters, goToVerse(idx), close() }
export function openSimilarPanel(panel, ctx, { surah, ayah, position, word }) {
  const { verses, chapters } = ctx;
  const targetIdx = verses.findIndex((v) => v.s === surah && v.a === ayah);
  const target = verses[targetIdx];
  let tab = 'verse';
  let phraseLength = 3;

  function render() {
    let body = '';
    if (tab === 'verse') body = renderVerseTab();
    else if (tab === 'word') body = renderWordTab();
    else body = renderPhraseTab();

    panel.innerHTML = `
      <div class="head">
        <strong>${chapters[surah - 1].name} ${surah}:${ayah}</strong>
        <button class="close" aria-label="Fermer">✕</button>
      </div>
      <div class="ar-text">${esc(target.text)}</div>
      <div class="chips">
        <button class="chip ${tab === 'verse' ? 'active' : ''}" data-tab="verse">Verset</button>
        <button class="chip ${tab === 'word' ? 'active' : ''}" data-tab="word">Mot</button>
        <button class="chip ${tab === 'phrase' ? 'active' : ''}" data-tab="phrase">Expression</button>
      </div>
      ${body}`;

    panel.querySelector('.close').onclick = ctx.close;
    panel.querySelectorAll('[data-tab]').forEach((b) => {
      b.onclick = () => { tab = b.dataset.tab; render(); };
    });
    panel.querySelectorAll('[data-goto]').forEach((b) => {
      b.onclick = () => ctx.goToVerse(Number(b.dataset.goto));
    });
    const minus = panel.querySelector('#phrase-minus');
    const plus = panel.querySelector('#phrase-plus');
    if (minus) minus.onclick = () => { phraseLength = Math.max(2, phraseLength - 1); render(); };
    if (plus) plus.onclick = () => { phraseLength = Math.min(6, phraseLength + 1); render(); };
  }

  function renderVerseTab() {
    const results = findSimilarVerses(verses, targetIdx);
    if (!results.length) return '<p>Aucun verset semblable.</p>';
    const identical = results.filter((r) => r.identical);
    const similar = results.filter((r) => !r.identical);
    const item = ({ idx, score }) => {
      const v = verses[idx];
      const { commonB } = lcs(target.normWords, v.normWords);
      return `<div class="sim-item">
        ${verseMeta(v, chapters, `<span class="score">${Math.round(score * 100)} %</span>`)}
        ${highlightedVerse(v, commonB)}
        <div class="btn-row"><button class="btn secondary" data-goto="${idx}">Aller au verset</button></div>
      </div>`;
    };
    return `
      ${identical.length ? `<h3>Identiques (${identical.length})</h3>${identical.map(item).join('')}` : ''}
      ${similar.length ? `<h3>Semblables (${similar.length})</h3>${similar.map(item).join('')}` : ''}`;
  }

  function renderWordTab() {
    const { exact, near, totalExact } = findWordOccurrences(verses, word);
    const item = ({ idx, pos }) => {
      const v = verses[idx];
      return `<div class="sim-item">
        ${verseMeta(v, chapters)}
        ${highlightedVerse(v, new Set([pos]))}
        <div class="btn-row"><button class="btn secondary" data-goto="${idx}">Aller au verset</button></div>
      </div>`;
    };
    return `
      <p class="ref">Mot : <span class="ar-text" style="font-size:22px">${esc(word)}</span>
      · ${totalExact} occurrence(s) identique(s)</p>
      ${exact.map(item).join('') || '<p>Aucune autre occurrence.</p>'}
      ${near.length ? `<h3>Formes proches</h3>${near.map(item).join('')}` : ''}`;
  }

  function renderPhraseTab() {
    // Expression = le mot touché et les suivants, longueur réglable.
    const start = Math.max(0, Math.min(position - 1, target.normWords.length - phraseLength));
    const phrase = target.normWords.slice(start, start + phraseLength);
    const display = target.text.split(' ').slice(start, start + phraseLength).join(' ');
    const { exact, oneOff } = findPhraseOccurrences(verses, phrase);
    const others = exact.filter((o) => o.idx !== targetIdx);
    const item = ({ idx, pos }) => {
      const v = verses[idx];
      const common = new Set(Array.from({ length: phraseLength }, (_, k) => pos + k));
      return `<div class="sim-item">
        ${verseMeta(v, chapters)}
        ${highlightedVerse(v, common)}
        <div class="btn-row"><button class="btn secondary" data-goto="${idx}">Aller au verset</button></div>
      </div>`;
    };
    return `
      <p class="ref">Expression : <span class="ar-text" style="font-size:22px">${esc(display)}</span></p>
      <div class="btn-row">
        <button class="btn secondary" id="phrase-minus">− mot</button>
        <button class="btn secondary" id="phrase-plus">+ mot</button>
      </div>
      <h3>Identiques (${others.length})</h3>
      ${others.map(item).join('') || '<p>Aucune autre occurrence.</p>'}
      ${oneOff.length ? `<h3>À un mot près (${oneOff.length})</h3>${oneOff.map(item).join('')}` : ''}`;
  }

  render();
}

// Utilisé par la recherche : normalise une saisie arabe ou française.
export function searchVerses(verses, query, limit = 40) {
  const qArabic = normalizeArabic(query);
  const qFr = query.toLowerCase().trim();
  const results = [];
  verses.forEach((v, idx) => {
    const hitArabic = qArabic && v.normWords.join(' ').includes(qArabic);
    const hitFr = qFr.length >= 3 && v.fr.toLowerCase().includes(qFr);
    if (hitArabic || hitFr) results.push(idx);
  });
  return results.slice(0, limit);
}

export { wordsOf };
