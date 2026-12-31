// Rendu d'une page du mushaf de Médine : 15 lignes, texte serré et ordonné,
// couleurs de tajwid, médaillons de fin de verset, en-têtes de sourate.

import { BASMALA, arabicNumber } from './logic.js';

const ZWJ = '‍'; // liant invisible : garde les ligatures malgré les couleurs

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// Transforme le texte tajwid de l'API (<rule class=...>) en fragments colorés.
// Le liant invisible (ZWJ) n'est posé qu'aux frontières INTERNES du mot :
// en début ou fin de mot, il forcerait une forme liée vers le vide et
// déformerait la première/dernière lettre. À l'intérieur, il garde
// l'attache entre lettres malgré le changement de couleur.
export function tajweedHtml(text) {
  if (!text) return '';
  const parts = text.split(/(<rule class=[a-z_-]+>|<\/rule>)/g).filter(Boolean);
  const visibleBefore = [];
  const visibleAfter = [];
  let seen = '';
  for (const part of parts) {
    visibleBefore.push(seen);
    if (!part.startsWith('<')) seen += part;
  }
  seen = '';
  for (let i = parts.length - 1; i >= 0; i--) {
    visibleAfter[i] = seen;
    if (!parts[i].startsWith('<')) seen = parts[i] + seen;
  }
  return parts.map((part, i) => {
    const open = part.match(/^<rule class=([a-z_-]+)>$/);
    if (open) return `${visibleBefore[i] ? ZWJ : ''}<span class="tj-${open[1]}">`;
    if (part === '</rule>') return `</span>${visibleAfter[i] ? ZWJ : ''}`;
    return escapeHtml(part);
  }).join('');
}

// Construit les 15 lignes de la page.
// pageVerses : réponse Quran.com ; chapters : liste des sourates.
export function renderPage(container, pageVerses, chapters, { tajwid, onWord }) {
  container.innerHTML = '';

  // Regroupe les mots par numéro de ligne (1..15).
  const lines = new Map();
  for (const verse of pageVerses) {
    const [s, a] = verse.verse_key.split(':').map(Number);
    for (const word of verse.words) {
      if (!lines.has(word.line_number)) lines.set(word.line_number, []);
      lines.get(word.line_number).push({ verse, s, a, word });
    }
  }

  // Lignes vides = en-tête de sourate et/ou basmala, comme dans le mushaf imprimé.
  const slots = [];
  for (let n = 1; n <= 15; n++) {
    if (lines.has(n)) { slots.push({ type: 'text', items: lines.get(n) }); continue; }
    // Quelle sourate commence après cette ligne vide ?
    let nextStart = null;
    for (let m = n + 1; m <= 15; m++) {
      if (lines.has(m)) {
        const first = lines.get(m)[0];
        if (first.a === 1) nextStart = first.s;
        break;
      }
    }
    if (nextStart) {
      // Deux lignes vides avant le texte : en-tête puis basmala.
      // Une seule en haut de page : basmala (en-tête en bas de la page précédente).
      // Une seule ailleurs, ou sourate sans basmala : en-tête.
      const chapter = chapters[nextStart - 1];
      let runStart = n;
      while (runStart > 1 && !lines.has(runStart - 1)) runStart--;
      let runEnd = n;
      while (runEnd < 15 && !lines.has(runEnd + 1)) runEnd++;
      const runLength = runEnd - runStart + 1;
      if (!chapter.bismillahPre) slots.push({ type: 'header', surah: nextStart });
      else if (runLength >= 2 && n === runStart) slots.push({ type: 'header', surah: nextStart });
      else if (runLength >= 2) slots.push({ type: 'basmala' });
      else if (n === 1) slots.push({ type: 'basmala' });
      else slots.push({ type: 'header', surah: nextStart });
    } else {
      // Une seule ligne vide tout en bas : en-tête de la sourate suivante
      // (ex. page 548). Plusieurs lignes vides (pages 1-2) : blanc décoratif.
      const last = pageVerses[pageVerses.length - 1];
      const [ls, la] = last.verse_key.split(':').map(Number);
      if (n === 15 && lines.has(14) && la === chapters[ls - 1].versesCount && ls < 114) {
        slots.push({ type: 'header', surah: ls + 1 });
      } else {
        slots.push({ type: 'blank' });
      }
    }
  }

  for (const slot of slots) {
    const div = document.createElement('div');
    if (slot.type === 'header') {
      div.className = 'surah-header';
      div.innerHTML = `<span>سورة ${chapters[slot.surah - 1].nameArabic}</span>`;
    } else if (slot.type === 'basmala') {
      div.className = 'basmala';
      // Texte continu, comme une vraie ligne du mushaf.
      div.textContent = BASMALA;
    } else if (slot.type === 'blank') {
      div.className = 'mushaf-line blank';
      div.innerHTML = '&nbsp;';
    } else {
      div.className = 'mushaf-line';
      // Ligne courte (fin de sourate) : centrée sur desktop ;
      // en mobile elle est justifiée pleine largeur (voir style.css),
      // sauf ligne très courte (≤ 2 éléments) qui resterait déformée.
      if (slot.items.length <= 5) div.classList.add('centered');
      if (slot.items.length <= 2) div.classList.add('very-short');
      slot.items.forEach(({ s, a, word }, index) => {
        // Espace normale entre mots : la ligne est un texte arabe continu,
        // justifié par CSS, pas des mots posés en flex avec de grands trous.
        if (index > 0) div.appendChild(document.createTextNode(' '));
        const span = document.createElement('span');
        if (word.char_type_name === 'end') {
          span.className = 'ayah-end';
          span.textContent = arabicNumber(a); // numéro dans le médaillon
        } else {
          span.className = 'w';
          span.dataset.s = s;
          span.dataset.a = a;
          span.dataset.pos = word.position;
          span.dataset.word = word.text_qpc_hafs;
          span.innerHTML = tajwid && word.text_uthmani_tajweed
            ? tajweedHtml(word.text_uthmani_tajweed)
            : escapeHtml(word.text_qpc_hafs);
        }
        div.appendChild(span);
      });
    }
    container.appendChild(div);
  }

  // Pages 1-2 : peu de lignes de contenu, on les répartit sur la hauteur.
  const contentRows = slots.filter((slot) => slot.type !== 'blank').length;
  container.classList.toggle('sparse', contentRows <= 10);
  container.dataset.rows = contentRows;
  fitPage(container);
  refitWhenFontReady(container);
  attachDoubleTap(container, onWord);

  const first = pageVerses[0];
  const [fs] = first.verse_key.split(':').map(Number);
  return {
    surahArabic: chapters[fs - 1].nameArabic,
    surahName: chapters[fs - 1].name,
    juz: first.juz_number,
    page: first.page_number,
  };
}

// La police du mushaf arrive par le réseau : si fitPage mesure avant
// son chargement, il mesure avec une police de secours (plus large)
// et fige une taille minuscule, mots collés. On recalcule donc dès
// que la vraie police est prête, et à chaque changement de taille
// du conteneur (fenêtre, zoom navigateur, rotation).
const refitObserved = new WeakSet();
function refitWhenFontReady(container) {
  if (document.fonts) {
    const refit = () => { if (container.isConnected) fitPage(container); };
    // Chargement explicite de la police du mushaf, puis recalcul.
    document.fonts.load('34px UthmanicHafs', 'بسم الله').then(refit).catch(() => {});
    document.fonts.ready.then(refit).catch(() => {});
    if (!refitObserved.has(document.fonts)) {
      refitObserved.add(document.fonts);
      document.fonts.addEventListener?.('loadingdone', refit);
    }
  }
  const wrap = container.parentElement;
  if (wrap && !refitObserved.has(wrap) && 'ResizeObserver' in window) {
    refitObserved.add(wrap);
    let lastW = 0;
    let lastH = 0;
    new ResizeObserver(() => {
      if (wrap.clientWidth === lastW && wrap.clientHeight === lastH) return;
      lastW = wrap.clientWidth;
      lastH = wrap.clientHeight;
      if (container.isConnected && container.children.length) fitPage(container);
    }).observe(wrap);
  }
  // Filet de sécurité : un recalcul après la première peinture,
  // au cas où la mise en page n'était pas stabilisée.
  requestAnimationFrame(() => { if (container.isConnected) fitPage(container); });
}

// Ajuste la taille du texte : la ligne la plus large doit tenir dans la page,
// et les 15 lignes dans la hauteur. C'est ce qui donne l'aspect serré du mushaf.
// Le zoom (A− / A+) élargit la page en CSS ; ici on suit en proportion.
export function fitPage(container) {
  const wrap = container.parentElement;
  if (!wrap || !container.children.length) return;
  const zoom = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--zoom'),
  ) || 1;

  // La page remplit tout l'espace disponible, fluidement :
  // hauteur pleine, largeur selon le ratio du mushaf, centrée sur desktop,
  // pleine largeur en mobile. Le zoom agrandit/rétrécit l'ensemble.
  const mobile = window.matchMedia('(max-width: 768px)').matches;
  // Mobile : page bord à bord, toute la largeur et la hauteur entre les barres.
  // Desktop : ratio mushaf, centrée.
  const availW = Math.max(200, wrap.clientWidth - (mobile ? 0 : 8));
  const availH = Math.max(200, wrap.clientHeight - (mobile ? 0 : 8));
  const pageW = mobile ? availW : Math.min(availW, availH * 0.74);
  container.style.width = `${pageW * zoom}px`;
  container.style.height = `${availH * zoom}px`;

  const cs = getComputedStyle(container);
  const innerW = container.clientWidth
    - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const innerH = container.clientHeight
    - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  if (innerW <= 0 || innerH <= 0) return;

  // Mesure des lignes à taille de référence, puis mise à l'échelle :
  // la ligne la plus large remplit la largeur intérieure de la page.
  const ref = 34;
  container.style.fontSize = `${ref}px`;
  // Mesure de la largeur naturelle du texte continu (espaces normales
  // comprises) : on neutralise la justification le temps de mesurer,
  // sinon chaque ligne mesurerait la pleine largeur.
  container.classList.add('measuring');
  let maxLine = 0;
  const range = document.createRange();
  for (const line of container.children) {
    if (line.classList.contains('blank') || line.classList.contains('surah-header')) continue;
    range.selectNodeContents(line);
    maxLine = Math.max(maxLine, range.getBoundingClientRect().width);
  }
  container.classList.remove('measuring');
  const rows = Number(container.dataset.rows) || 15;
  const sparse = container.classList.contains('sparse');
  // Hauteur : les lignes de contenu se répartissent sur toute la page.
  // Pages pleines : 15 lignes. Pages 1-2 : seulement leurs lignes,
  // donc un texte beaucoup plus grand, centré, sans grand vide.
  const effectiveRows = sparse ? Math.max(rows, 1) : 15;
  const lineFactor = mobile ? 1.72 : 1.82; // aligné sur line-height CSS
  const heightSize = innerH / (effectiveRows * lineFactor);
  let size = heightSize;
  // 0.992 : petite marge pour le trait épaissi des lettres (text-stroke),
  // qui déborde très légèrement de la largeur mesurée.
  // Garde-fou mesure : une ligne du mushaf à 34px ne dépasse jamais
  // ~2,4× la largeur intérieure (mobile étroit compris). Au-delà, la
  // mesure est fausse (police de secours, cache mixte) : on l'ignore
  // et on se fie à la hauteur, en attendant le recalcul police prête.
  if (maxLine > 0 && maxLine <= innerW * 2.4) {
    size = Math.min(size, (ref * innerW * 0.992) / maxLine);
  }
  // Plancher proportionnel à la page : la police ne doit jamais être
  // minuscule par rapport à la page (bug capture utilisatrice).
  // Une vraie page pleine est à ~innerW/17, les pages 1-2 plus haut ;
  // innerW/24 reste donc sous le normal, il ne sert qu'en secours,
  // sans dépasser de beaucoup ce que la hauteur permet.
  const floor = Math.min(innerW / 24, heightSize * 1.2);
  size = Math.max(floor, Math.min(88 * zoom, size));
  container.style.fontSize = `${size}px`;
}

// Double-clic / double-toucher sur un mot -> panneau des semblables.
function attachDoubleTap(container, onWord) {
  let lastTime = 0;
  let lastTarget = null;
  container.addEventListener('click', (event) => {
    const el = event.target.closest('.w');
    if (!el) return;
    const now = Date.now();
    if (el === lastTarget && now - lastTime < 400) {
      onWord({
        surah: Number(el.dataset.s),
        ayah: Number(el.dataset.a),
        position: Number(el.dataset.pos),
        word: el.dataset.word,
      });
      lastTime = 0;
      lastTarget = null;
    } else {
      lastTime = now;
      lastTarget = el;
    }
  });
}

// Balayage : vers la droite = page suivante (sens de lecture arabe), et inverse.
export function attachSwipe(element, onNext, onPrev) {
  let startX = null;
  element.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
  element.addEventListener('touchend', (e) => {
    if (startX === null) return;
    // Page zoomée plus large que l'écran : le geste sert à défiler, pas à tourner.
    if (element.scrollWidth > element.clientWidth + 4) { startX = null; return; }
    const dx = e.changedTouches[0].clientX - startX;
    if (dx > 60) onNext();
    else if (dx < -60) onPrev();
    startX = null;
  }, { passive: true });
}
