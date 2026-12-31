// Point d'entrée : chargement, menu burger, navigation entre les onglets.

import { loadPage, loadQuran } from './data.js';
import { attachSwipe, fitPage, renderPage } from './mushaf.js';
import { openSimilarPanel, searchVerses } from './similar.js';
import {
  intervalLabel, renderMemo, renderOral, renderRevisions,
} from './study.js';
import { hizbInterval, juzInterval } from './logic.js';
import { dueReviews, getState, saveState } from './state.js';

const $ = (sel) => document.querySelector(sel);

let ctx = null; // { verses, chapters, meta, goToVerse }
let currentPage = getState().page || 1;
let returnPage = null; // page à retrouver après « Aller au verset »

async function init() {
  applySettings();
  showOverlay('Chargement du Coran…');
  try {
    const data = await loadQuran(showOverlay);
    ctx = { ...data, goToVerse };
    hideOverlay();
    await showPage(currentPage);
    updateDueBadge();
  } catch (err) {
    // Premier lancement sans connexion : message court, réessayer.
    showOverlay('Connexion nécessaire au premier lancement.', true);
    console.error(err);
  }
}

function showOverlay(text, retry = false) {
  $('#overlay').hidden = false;
  $('#overlay-text').textContent = text;
  $('#overlay-retry').hidden = !retry;
}
function hideOverlay() { $('#overlay').hidden = true; }
$('#overlay-retry').onclick = init;

// --- Réglages ---
function applySettings() {
  const state = getState();
  document.body.classList.toggle('night', state.night);
  $('#toggle-tajwid').setAttribute('aria-pressed', String(Boolean(state.tajwid)));
  $('#toggle-night').setAttribute('aria-pressed', String(Boolean(state.night)));
  // Taille de l'écriture : variable CSS lue par la page du mushaf.
  const zoom = Math.min(1.5, Math.max(0.8, state.zoom || 1));
  document.documentElement.style.setProperty('--zoom', zoom);
  $('#zoom-label').textContent = `${Math.round(zoom * 100)} %`;
  document.querySelectorAll('[data-zoom]').forEach((b) => {
    b.disabled = (Number(b.dataset.zoom) < 0 && zoom <= 0.8)
      || (Number(b.dataset.zoom) > 0 && zoom >= 1.5);
  });
  updateHints();
}

// Mentions à droite dans le menu, comme la maquette : « page N ».
function updateHints() {
  $('#translation-hint').textContent = `page ${currentPage}`;
  $('#bookmark-hint').textContent = `page ${currentPage}`;
}
$('#toggle-tajwid').onclick = () => {
  saveState({ tajwid: !getState().tajwid });
  applySettings();
  showPage(currentPage);
};
$('#toggle-night').onclick = () => {
  saveState({ night: !getState().night });
  applySettings();
};
// Agrandir / rétrécir l'écriture (barre du haut et menu), sauvegardé.
document.querySelectorAll('[data-zoom]').forEach((b) => {
  b.onclick = () => {
    const zoom = Math.min(1.5, Math.max(0.8,
      Math.round(((getState().zoom || 1) + Number(b.dataset.zoom) * 0.1) * 10) / 10));
    saveState({ zoom });
    applySettings();
    fitPage($('#page'));
  };
});

// --- Menu burger ---
function openDrawer() {
  $('#drawer').classList.add('open');
  $('#drawer').setAttribute('aria-hidden', 'false');
  $('#drawer-backdrop').hidden = false;
  updateDueBadge();
}
function closeDrawer() {
  $('#drawer').classList.remove('open');
  $('#drawer').setAttribute('aria-hidden', 'true');
  $('#drawer-backdrop').hidden = true;
}
$('#burger-btn').onclick = openDrawer;
$('#drawer-close').onclick = closeDrawer;
$('#drawer-backdrop').onclick = closeDrawer;
// Barre du haut : loupe et traduction, comme la maquette.
$('#top-search').onclick = () => showView('search');
$('#top-translation').onclick = () => showView('translation');

function updateDueBadge() {
  const n = dueReviews().length;
  const badge = $('#due-badge');
  badge.hidden = n === 0;
  badge.textContent = n;
}

// --- Navigation entre onglets ---
function showView(name) {
  closeDrawer();
  closeSimilar();
  const mushaf = $('#view-mushaf');
  const panel = $('#view-panel');
  if (name === 'mushaf') {
    mushaf.hidden = false;
    panel.hidden = true;
    fitPage($('#page'));
    return;
  }
  mushaf.hidden = true;
  panel.hidden = false;
  panel.scrollTop = 0;
  if (!ctx) return;
  if (name === 'index') renderIndex(panel);
  else if (name === 'revisions') renderRevisions(panel, ctx);
  else if (name === 'memo') renderMemo(panel, ctx);
  else if (name === 'oral') renderOral(panel, ctx);
  else if (name === 'search') renderSearch(panel);
  else if (name === 'translation') renderTranslation(panel);
}
document.querySelectorAll('#drawer-list [data-view]').forEach((b) => {
  b.onclick = () => showView(b.dataset.view);
});

// --- Signet ---
function toggleBookmark() {
  const state = getState();
  if (state.bookmark === currentPage) {
    saveState({ bookmark: null });
  } else if (state.bookmark && $('#view-mushaf').hidden === false && confirm(`Aller au signet (page ${state.bookmark}) ?`)) {
    showView('mushaf');
    showPage(state.bookmark);
    return;
  } else {
    saveState({ bookmark: currentPage });
  }
  closeDrawer();
}
$('#drawer-bookmark').onclick = toggleBookmark;

// --- Lecture du mushaf ---
async function showPage(page) {
  currentPage = Math.min(604, Math.max(1, page));
  saveState({ page: currentPage });
  const pageEl = $('#page');
  pageEl.innerHTML = '<div class="mushaf-line centered">…</div>';
  try {
    const pageVerses = await loadPage(currentPage);
    const info = renderPage(pageEl, pageVerses, ctx.chapters, {
      tajwid: getState().tajwid,
      onWord: openSimilar,
    });
    $('#page-info').innerHTML =
      `<span class="ar">سورة ${info.surahArabic}</span><span class="pageno">${info.page}</span><span class="ar">الجزء ${info.juz}</span>`;
    updateHints();
  } catch (err) {
    pageEl.innerHTML = '<div class="mushaf-line centered">Page indisponible hors ligne.</div>';
    console.error(err);
  }
}
$('#next-page').onclick = () => showPage(currentPage + 1);
$('#prev-page').onclick = () => showPage(currentPage - 1);
attachSwipe($('#page-wrap'), () => showPage(currentPage + 1), () => showPage(currentPage - 1));
window.addEventListener('resize', () => fitPage($('#page')));

// Aller à un verset depuis le panneau des semblables, avec retour possible.
function goToVerse(idx) {
  returnPage = currentPage;
  closeSimilar();
  showView('mushaf');
  showPage(ctx.verses[idx].page);
}

// --- Panneau des semblables ---
function openSimilar(wordInfo) {
  const panel = $('#similar-panel');
  panel.hidden = false;
  $('#similar-backdrop').hidden = false;
  openSimilarPanel(panel, { ...ctx, close: closeSimilar }, wordInfo);
}
function closeSimilar() {
  $('#similar-panel').hidden = true;
  $('#similar-backdrop').hidden = true;
}
$('#similar-backdrop').onclick = closeSimilar;

// --- Index : Sourates / Juz' / Hizb / Pages ---
function renderIndex(el) {
  let tab = 'surahs';
  function render() {
    let body = '';
    if (tab === 'surahs') {
      body = ctx.chapters.map((c) => `
        <button class="list-item" data-page="${c.pages[0]}">
          <span>${c.id}. ${c.name} <span class="ref">${c.nameFr} · ${c.versesCount} versets · p. ${c.pages[0]}</span></span>
          <span class="ar" dir="rtl">${c.nameArabic}</span>
        </button>`).join('');
    } else if (tab === 'juz') {
      body = Array.from({ length: 30 }, (_, i) => {
        const interval = juzInterval(ctx.verses, ctx.meta, i + 1);
        return `<button class="list-item" data-page="${interval.startPage}">
          <span>Juz' ${i + 1} <span class="ref">${intervalLabel(ctx, interval)}</span></span>
        </button>`;
      }).join('');
    } else if (tab === 'hizb') {
      body = Array.from({ length: 60 }, (_, i) => {
        const interval = hizbInterval(ctx.verses, ctx.meta, i + 1);
        return `<button class="list-item" data-page="${interval.startPage}">
          <span>Hizb ${i + 1} <span class="ref">${intervalLabel(ctx, interval)}</span></span>
        </button>`;
      }).join('');
    } else {
      body = `<label class="field"><span>Page (1–604)</span>
        <input type="number" id="index-page" min="1" max="604" value="${currentPage}"></label>
        <div class="btn-row"><button class="btn" id="index-go">Aller</button></div>`;
    }
    el.innerHTML = `
      <h2>Index</h2>
      <div class="chips">
        ${[['surahs', 'Sourates'], ['juz', "Juz'"], ['hizb', 'Hizb'], ['pages', 'Pages']]
          .map(([t, label]) => `<button class="chip ${tab === t ? 'active' : ''}" data-tab="${t}">${label}</button>`).join('')}
      </div>
      ${body}`;
    el.querySelectorAll('[data-tab]').forEach((b) => {
      b.onclick = () => { tab = b.dataset.tab; render(); };
    });
    el.querySelectorAll('[data-page]').forEach((b) => {
      b.onclick = () => { showView('mushaf'); showPage(Number(b.dataset.page)); };
    });
    const go = el.querySelector('#index-go');
    if (go) {
      go.onclick = () => {
        showView('mushaf');
        showPage(Number(el.querySelector('#index-page').value) || 1);
      };
    }
  }
  render();
}

// --- Recherche (arabe ou français) ---
function renderSearch(el) {
  el.innerHTML = `
    <h2>Recherche</h2>
    <input type="text" id="search-input" placeholder="Mot arabe ou français…">
    <div id="search-results" style="margin-top:14px"></div>`;
  const input = el.querySelector('#search-input');
  input.focus();
  input.oninput = () => {
    const results = searchVerses(ctx.verses, input.value);
    el.querySelector('#search-results').innerHTML = results.map((idx) => {
      const v = ctx.verses[idx];
      return `<div class="card">
        <div class="ref">${ctx.chapters[v.s - 1].name} ${v.s}:${v.a} · page ${v.page}</div>
        <div class="ar-text">${v.text}</div>
        <p class="fr-text">${v.fr}</p>
        <div class="btn-row"><button class="btn secondary" data-goto="${idx}">Aller au verset</button></div>
      </div>`;
    }).join('') || (input.value.trim() ? '<p>Aucun résultat.</p>' : '');
    el.querySelectorAll('[data-goto]').forEach((b) => {
      b.onclick = () => goToVerse(Number(b.dataset.goto));
    });
  };
}

// --- Traduction de la page courante (hors page du mushaf) ---
function renderTranslation(el) {
  const verses = ctx.verses.filter((v) => v.page === currentPage);
  el.innerHTML = `
    <h2>Traduction — page ${currentPage}</h2>
    ${verses.map((v) => `
      <div class="card">
        <div class="ref">${ctx.chapters[v.s - 1].name} ${v.s}:${v.a}</div>
        <div class="ar-text">${v.text}</div>
        <p class="fr-text">${v.fr}</p>
      </div>`).join('')}`;
}

// --- PWA : service worker (cache de l'app, lecture hors ligne) ---
if ('serviceWorker' in navigator) {
  // Vérifie les mises à jour à chaque ouverture, recharge une fois si nouvelle version.
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloaded) { reloaded = true; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js')
    .then((reg) => reg.update())
    .catch(() => { /* app utilisable sans */ });
}

init();
