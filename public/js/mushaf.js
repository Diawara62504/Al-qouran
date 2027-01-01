// Rendu d'une page du mushaf : flux continu justifié pleine largeur,
// médaillons de fin de verset, en-têtes de sourate.
// Le texte affiché est EXACTEMENT text_qpc_hafs de l'API Quran.com :
// aucun découpage, aucune recoloration, aucun caractère inséré.
// Seules frontières : les espaces entre mots (span par mot, pour le
// double-clic), l'intérieur de chaque mot n'est jamais touché.

import { BASMALA, arabicNumber } from './logic.js';

// Construit la page en FLUX CONTINU : mêmes versets par page que le
// mushaf de Médine (pagination et navigation inchangées), mais à
// l'intérieur le texte coule librement, justifié pleine largeur,
// retours à la ligne naturels selon l'écran. Forcer les retours de
// l'imprimé causait les espacements ; ce qui compte est le texte
// présenté comme dans le mushaf, lettres bien enchaînées.
// pageVerses : réponse Quran.com ; chapters : liste des sourates.
export function renderPage(container, pageVerses, chapters, { onWord }) {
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
        span.textContent = word.text_qpc_hafs; // texte API tel quel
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
