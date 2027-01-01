// Rendu d'une page du mushaf : flux continu justifié pleine largeur,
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
//
// Exception lam-alif (لا، لآ، لأ، لإ) : c'est UN seul glyphe du mushaf.
// Si une règle coupe entre le ل et le ا (ex. إِلَّآ : la madda colore
// َآ seule), le navigateur façonne deux glyphes séparés et décalés,
// le ZWJ ne suffit pas. On donne donc toute la ligature — ل, ses signes,
// ا et ses signes — à un seul fragment, de la couleur de la règle qui
// touche le ا (sinon celle du ل) : la ligature reste liée et colorée.
const LAM = 'ل';
const ALEFS = new Set(['ا', 'آ', 'أ', 'إ', 'ٱ']); // ا آ أ إ ٱ
const isMark = (ch) => /[\u064b-\u0655\u0670\u06d6-\u06ed]/.test(ch);

export function tajweedHtml(text) {
  if (!text) return '';
  // Caractère par caractère, avec la classe de règle qui le colore.
  const chars = [];
  const stack = [];
  for (const part of text.split(/(<rule class=[a-z_-]+>|<\/rule>)/g).filter(Boolean)) {
    const open = part.match(/^<rule class=([a-z_-]+)>$/);
    if (open) { stack.push(open[1]); continue; }
    if (part === '</rule>') { stack.pop(); continue; }
    for (const ch of part) chars.push({ ch, cls: stack[stack.length - 1] || null });
  }
  // Ligatures lam-alif : une seule couleur pour tout le glyphe.
  for (let i = 0; i < chars.length; i++) {
    if (chars[i].ch !== LAM) continue;
    let j = i + 1;
    while (j < chars.length && isMark(chars[j].ch)) j++;
    if (j >= chars.length || !ALEFS.has(chars[j].ch)) continue;
    let end = j + 1;
    while (end < chars.length && isMark(chars[end].ch)) end++;
    const cls = chars[j].cls || chars[i].cls;
    for (let k = i; k < end; k++) chars[k].cls = cls;
    i = end - 1;
  }
  // Regroupe les caractères voisins de même couleur en fragments.
  let html = '';
  let run = null;
  const flush = (nextCh) => {
    if (!run) return;
    const body = escapeHtml(run.text);
    html += run.cls ? `<span class="tj-${run.cls}">${body}</span>` : body;
    // Liant seulement entre deux lettres du même mot, jamais
    // contre une espace (il déformerait la lettre voisine).
    if (nextCh && nextCh !== ' ' && !run.text.endsWith(' ')) html += ZWJ;
    run = null;
  };
  for (const { ch, cls } of chars) {
    if (run && run.cls === cls) run.text += ch;
    else { flush(ch); run = { cls, text: ch }; }
  }
  flush(null);
  return html;
}

// Construit la page en FLUX CONTINU : mêmes versets par page que le
// mushaf de Médine (pagination et navigation inchangées), mais à
// l'intérieur le texte coule librement, justifié pleine largeur,
// retours à la ligne naturels selon l'écran. Forcer les retours de
// l'imprimé causait les espacements ; ce qui compte est le texte
// présenté comme dans le mushaf, lettres bien enchaînées.
// pageVerses : réponse Quran.com ; chapters : liste des sourates.
export function renderPage(container, pageVerses, chapters, { tajwid, onWord }) {
  container.innerHTML = '';
  container.classList.remove('sparse', 'measuring');
  delete container.dataset.rows;

  let flow = null; // paragraphe de flux courant (une sourate à la fois)
  const newFlow = () => {
    flow = document.createElement('div');
    flow.className = 'mushaf-flow';
    container.appendChild(flow);
    return flow;
  };

  for (const verse of pageVerses) {
    const [s, a] = verse.verse_key.split(':').map(Number);
    if (a === 1) {
      // Une sourate commence sur cette page : en-tête, puis basmala
      // (sauf Al-Fatiha dont le premier verset est la basmala, et
      // At-Tawba qui n'en a pas — bismillahPre dit lesquels).
      const header = document.createElement('div');
      header.className = 'surah-header';
      header.innerHTML = `<span>سورة ${chapters[s - 1].nameArabic}</span>`;
      container.appendChild(header);
      if (chapters[s - 1].bismillahPre) {
        const basmala = document.createElement('div');
        basmala.className = 'basmala';
        basmala.textContent = BASMALA;
        container.appendChild(basmala);
      }
      newFlow();
    } else if (!flow) {
      newFlow();
    }
    for (const word of verse.words) {
      // Espace normale entre mots : texte arabe continu, justifié
      // par CSS, retours naturels — pas de mots posés en flex.
      if (flow.childNodes.length) flow.appendChild(document.createTextNode(' '));
      const span = document.createElement('span');
      if (word.char_type_name === 'end') {
        span.className = 'ayah-end';
        span.textContent = arabicNumber(a); // médaillon dans le flux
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
      flow.appendChild(span);
    }
  }

  fitPage(container);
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

// La taille des lettres est régulière et confortable, réglée en CSS
// selon la largeur d'écran et le zoom A− / A+ — plus de calcul pour
// caser 15 lignes. fitPage ne fait que rendre la page à son flux
// naturel pleine largeur (et effacer d'anciens styles en ligne).
export function fitPage(container) {
  if (!container) return;
  container.style.width = '';
  container.style.height = '';
  container.style.fontSize = '';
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
