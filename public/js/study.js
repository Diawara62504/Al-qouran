// Mémorisation, révisions et interrogation orale.

import {
  ALIASES, JUZ_NAMES, correctRecitation, hizbInterval, hizbsOfJuz,
  juzInterval, normalizeName, pageInterval, surahInterval,
} from './logic.js';
import { loadVerseTajweed, verseAudioUrl } from './data.js';
import { tajweedHtml } from './mushaf.js';
import {
  dueReviews, getState, markLearned, saveState, scheduleReview,
} from './state.js';

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function refOf(verse) { return `${verse.s}:${verse.a}`; }

// Icônes contour, comme la maquette (aucun emoji).
const MIC_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/></svg>';
const STOP_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';

// Texte d'un intervalle : d'où à où, pages, juz'/hizb.
export function intervalLabel(ctx, interval) {
  const { verses, chapters } = ctx;
  const start = verses[interval.startIdx];
  const end = verses[interval.endIdx];
  const hizbOf = (v) => Math.ceil(v.hizbQuarter / 4);
  return `${chapters[start.s - 1].name} ${interval.startRef} → ${chapters[end.s - 1].name} ${interval.endRef}`
    + ` · pages ${interval.startPage}–${interval.endPage}`
    + ` · juz' ${start.juz}${end.juz !== start.juz ? `–${end.juz}` : ''}`
    + ` · hizb ${hizbOf(start)}${hizbOf(end) !== hizbOf(start) ? `–${hizbOf(end)}` : ''}`
    + ` · ${interval.count} versets`;
}

// Trouve une sourate par numéro ou par nom ('Amma, An-Nas, 78…).
export function findSurah(ctx, input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const num = Number(raw);
  if (Number.isInteger(num) && num >= 1 && num <= 114) return num;
  const q = normalizeName(raw);
  if (ALIASES[q.replace(/\s/g, '')]) return ALIASES[q.replace(/\s/g, '')];
  const exact = ctx.chapters.find((c) =>
    normalizeName(c.name) === q || normalizeName(c.nameFr) === q
    || normalizeName(c.name).replace(/^(al|an|as|at|az|ad|ar) /, '') === q);
  if (exact) return exact.id;
  const partial = ctx.chapters.find((c) => normalizeName(c.name).includes(q));
  return partial ? partial.id : null;
}

// Trouve un juz' par numéro ou par nom ('Amma = 30).
export function findJuz(input) {
  const raw = String(input || '').trim();
  const num = Number(raw);
  if (Number.isInteger(num) && num >= 1 && num <= 30) return num;
  const q = normalizeName(raw).replace(/\s/g, '');
  if (q === 'amma') return 30;
  const idx = JUZ_NAMES.findIndex((n) => normalizeName(n).replace(/\s/g, '') === q);
  return idx >= 0 ? idx + 1 : null;
}

// --- Onglet Mémorisation ---

export function renderMemo(el, ctx) {
  const state = getState();
  let type = 'juz';
  let preview = null; // intervalle calculé avant enregistrement

  function planHtml() {
    const level = state.level;
    const learned = new Set(state.learned);
    const from = level ? level.startIdx : 0;
    const to = level ? level.endIdx : ctx.verses.length - 1;
    const next = [];
    for (let i = from; i <= to && next.length < state.dailyNew; i++) {
      if (!learned.has(refOf(ctx.verses[i]))) next.push(i);
    }
    const learnedInLevel = ctx.verses
      .slice(from, to + 1)
      .filter((v) => learned.has(refOf(v))).length;
    return `
      <h3>Plan du jour</h3>
      <div class="card">
        <p>Constance : ${state.streak.count} jour(s) · Appris : ${learnedInLevel} verset(s)
        · Révisions dues : ${dueReviews().length}</p>
        <label class="field"><span>Nouveaux versets par jour</span>
          <select id="daily-new">
            ${[3, 5, 10].map((n) => `<option ${n === state.dailyNew ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </label>
        ${next.map((i) => {
          const v = ctx.verses[i];
          return `<div class="list-item">
            <span><strong>${ctx.chapters[v.s - 1].name} ${refOf(v)}</strong>
            <span class="ar" dir="rtl">${esc(v.text.split(' ').slice(0, 6).join(' '))}…</span></span>
            <span>
              <button class="btn secondary" data-goto="${i}">Page</button>
              <button class="btn" data-learned="${refOf(v)}">Appris ✓</button>
            </span>
          </div>`;
        }).join('') || '<p>Tout est appris dans ce niveau.</p>'}
      </div>`;
  }

  function render() {
    const level = getState().level;
    el.innerHTML = `
      <h2>Mémorisation</h2>
      <h3>Mon niveau</h3>
      ${level ? `<div class="interval-box"><strong>${esc(level.label)}</strong><br>${esc(intervalLabel(ctx, level))}</div>` : ''}
      <div class="chips">
        <button class="chip ${type === 'juz' ? 'active' : ''}" data-type="juz">Juz'</button>
        <button class="chip ${type === 'hizb' ? 'active' : ''}" data-type="hizb">Hizb</button>
        <button class="chip ${type === 'interval' ? 'active' : ''}" data-type="interval">Intervalle</button>
      </div>
      ${type === 'interval' ? `
        <label class="field"><span>De (nom ou numéro)</span>
          <input type="text" id="level-from" placeholder="Ex. 'Amma ou 78"></label>
        <label class="field"><span>À (nom ou numéro)</span>
          <input type="text" id="level-to" placeholder="Ex. An-Nas ou 114"></label>`
        : `<label class="field"><span>${type === 'juz' ? "Juz' (numéro ou nom)" : 'Hizb (numéro)'}</span>
          <input type="text" id="level-one" placeholder="${type === 'juz' ? "Ex. 30 ou 'Amma" : 'Ex. 59'}"></label>`}
      <div id="level-preview"></div>
      <div class="btn-row">
        <button class="btn secondary" id="level-check">Voir l'intervalle</button>
        <button class="btn" id="level-save" disabled>Enregistrer mon niveau</button>
      </div>
      ${planHtml()}`;

    el.querySelectorAll('[data-type]').forEach((b) => {
      b.onclick = () => { type = b.dataset.type; preview = null; render(); };
    });
    el.querySelector('#daily-new').onchange = (e) => {
      saveState({ dailyNew: Number(e.target.value) });
      render();
    };
    el.querySelectorAll('[data-goto]').forEach((b) => {
      b.onclick = () => ctx.goToVerse(Number(b.dataset.goto));
    });
    el.querySelectorAll('[data-learned]').forEach((b) => {
      b.onclick = () => { markLearned(b.dataset.learned); render(); };
    });

    el.querySelector('#level-check').onclick = () => {
      preview = computeLevel();
      const box = el.querySelector('#level-preview');
      if (!preview) {
        box.innerHTML = '<div class="interval-box">Introuvable. Vérifie le nom ou le numéro.</div>';
        el.querySelector('#level-save').disabled = true;
        return;
      }
      box.innerHTML = `<div class="interval-box"><strong>${esc(preview.label)}</strong><br>${esc(intervalLabel(ctx, preview))}</div>`;
      el.querySelector('#level-save').disabled = false;
    };
    el.querySelector('#level-save').onclick = () => {
      if (!preview) return;
      saveState({ level: preview });
      render();
    };
  }

  function computeLevel() {
    if (type === 'juz') {
      const juz = findJuz(el.querySelector('#level-one').value);
      if (!juz) return null;
      return { type, label: `Juz' ${juz} — ${JUZ_NAMES[juz - 1]}`, ...juzInterval(ctx.verses, ctx.meta, juz) };
    }
    if (type === 'hizb') {
      const hizb = Number(el.querySelector('#level-one').value);
      if (!Number.isInteger(hizb) || hizb < 1 || hizb > 60) return null;
      return { type, label: `Hizb ${hizb}`, ...hizbInterval(ctx.verses, ctx.meta, hizb) };
    }
    const from = findSurah(ctx, el.querySelector('#level-from').value);
    const to = findSurah(ctx, el.querySelector('#level-to').value);
    if (!from || !to || to < from) return null;
    const start = surahInterval(ctx.verses, from);
    const end = surahInterval(ctx.verses, to);
    return {
      type,
      label: `${ctx.chapters[from - 1].name} → ${ctx.chapters[to - 1].name}`,
      startIdx: start.startIdx, endIdx: end.endIdx,
      startRef: start.startRef, endRef: end.endRef,
      startPage: start.startPage, endPage: end.endPage,
      count: end.endIdx - start.startIdx + 1,
    };
  }

  render();
}

// --- Onglet Révisions ---

export function renderRevisions(el, ctx) {
  const due = dueReviews();
  el.innerHTML = `
    <h2>Révisions</h2>
    ${due.length ? '' : '<div class="card">Rien à réviser aujourd\'hui.</div>'}
    ${due.map((ref) => {
      const [s, a] = ref.split(':').map(Number);
      const idx = ctx.verses.findIndex((v) => v.s === s && v.a === a);
      const v = ctx.verses[idx];
      return `<div class="list-item">
        <span><strong>${ctx.chapters[s - 1].name} ${ref}</strong> · page ${v.page}</span>
        <span>
          <button class="btn secondary" data-listen="${v.global}">Écouter</button>
          <button class="btn" data-recite="${idx}">Réciter</button>
        </span>
      </div>`;
    }).join('')}
    <div id="revision-session"></div>`;

  el.querySelectorAll('[data-listen]').forEach((b) => {
    b.onclick = () => new Audio(verseAudioUrl(Number(b.dataset.listen))).play();
  });
  el.querySelectorAll('[data-recite]').forEach((b) => {
    b.onclick = () => {
      const idx = Number(b.dataset.recite);
      startSession(el.querySelector('#revision-session'), ctx, {
        promptIdx: idx > 0 ? idx - 1 : null,
        targetIdxs: [idx],
        onDone: () => renderRevisions(el, ctx),
      });
      el.querySelector('#revision-session').scrollIntoView({ behavior: 'smooth' });
    };
  });
}

// --- Onglet Interrogation ---

export function renderOral(el, ctx) {
  let scopeType = getState().level ? 'level' : 'juz';
  let scope = getState().level; // intervalle choisi
  let count = 3;

  function scopeHtml() {
    if (scopeType === 'level') {
      return scope
        ? `<div class="interval-box"><strong>${esc(scope.label)}</strong><br>${esc(intervalLabel(ctx, scope))}</div>`
        : '<div class="interval-box">Aucun niveau enregistré : va dans Mémorisation.</div>';
    }
    if (scopeType === 'juz') {
      return `<div class="grid-nums">${Array.from({ length: 30 }, (_, i) =>
        `<button data-juz="${i + 1}">${i + 1}</button>`).join('')}</div>
        <div id="scope-detail"></div>`;
    }
    if (scopeType === 'hizb') {
      return `<div class="grid-nums">${Array.from({ length: 60 }, (_, i) =>
        `<button data-hizb="${i + 1}">${i + 1}</button>`).join('')}</div>
        <div id="scope-detail"></div>`;
    }
    if (scopeType === 'surah') {
      return `<label class="field"><span>Sourate</span>
        <select id="scope-surah">${ctx.chapters.map((c) =>
          `<option value="${c.id}">${c.id}. ${esc(c.name)}</option>`).join('')}</select></label>
        <div id="scope-detail"></div>`;
    }
    return `<label class="field"><span>Page (1–604)</span>
      <input type="number" id="scope-page" min="1" max="604" value="582"></label>
      <div id="scope-detail"></div>`;
  }

  function showDetail(interval, label) {
    scope = { ...interval, label };
    const box = el.querySelector('#scope-detail');
    if (box) {
      box.innerHTML = `<div class="interval-box"><strong>${esc(label)}</strong><br>${esc(intervalLabel(ctx, interval))}</div>`;
    }
    el.querySelector('#oral-start').disabled = false;
  }

  function render() {
    el.innerHTML = `
      <h2>Interrogation</h2>
      <div class="chips">
        ${[['level', 'Mon niveau'], ['juz', "Juz'"], ['hizb', 'Hizb'], ['surah', 'Sourate'], ['page', 'Page']]
          .map(([t, label]) => `<button class="chip ${scopeType === t ? 'active' : ''}" data-scope="${t}">${label}</button>`).join('')}
      </div>
      <div id="scope-box">${scopeHtml()}</div>
      <label class="field"><span>Nombre de versets à réciter après le verset donné</span></label>
      <div class="chips">
        ${[1, 3, 5, 10].map((n) => `<button class="chip ${count === n ? 'active' : ''}" data-count="${n}">${n}</button>`).join('')}
      </div>
      <div class="btn-row">
        <button class="btn" id="oral-start" ${scope ? '' : 'disabled'}>Commencer</button>
      </div>
      <div id="oral-session"></div>`;

    el.querySelectorAll('[data-scope]').forEach((b) => {
      b.onclick = () => {
        scopeType = b.dataset.scope;
        scope = scopeType === 'level' ? getState().level : null;
        render();
      };
    });
    el.querySelectorAll('[data-count]').forEach((b) => {
      b.onclick = () => { count = Number(b.dataset.count); render(); };
    });

    // Cliquer un juz' : son intervalle d'où à où + ses deux hizb, cliquables.
    el.querySelectorAll('[data-juz]').forEach((b) => {
      b.onclick = () => {
        const juz = Number(b.dataset.juz);
        const interval = juzInterval(ctx.verses, ctx.meta, juz);
        const [h1, h2] = hizbsOfJuz(juz);
        showDetail(interval, `Juz' ${juz} — ${JUZ_NAMES[juz - 1]}`);
        const box = el.querySelector('#scope-detail');
        box.innerHTML += `
          <div class="btn-row">
            <button class="btn secondary" data-hizb-choice="${h1}">Hizb ${h1} : ${esc(intervalLabel(ctx, hizbInterval(ctx.verses, ctx.meta, h1)))}</button>
          </div>
          <div class="btn-row">
            <button class="btn secondary" data-hizb-choice="${h2}">Hizb ${h2} : ${esc(intervalLabel(ctx, hizbInterval(ctx.verses, ctx.meta, hiz2)))}</button>
          </div>`;
        box.querySelectorAll('[data-hizb-choice]').forEach((hb) => {
          hb.onclick = () => {
            const hizb = Number(hb.dataset.hizbChoice);
            showDetail(hizbInterval(ctx.verses, ctx.meta, hizb), `Hizb ${hizb}`);
          };
        });
      };
    });
    el.querySelectorAll('[data-hizb]').forEach((b) => {
      b.onclick = () => {
        const hizb = Number(b.dataset.hizb);
        showDetail(hizbInterval(ctx.verses, ctx.meta, hizb), `Hizb ${hizb}`);
      };
    });
    const surahSelect = el.querySelector('#scope-surah');
    if (surahSelect) {
      const update = () => {
        const s = Number(surahSelect.value);
        showDetail(surahInterval(ctx.verses, s), ctx.chapters[s - 1].name);
      };
      surahSelect.onchange = update;
      update();
    }
    const pageInput = el.querySelector('#scope-page');
    if (pageInput) {
      const update = () => {
        const p = Math.min(604, Math.max(1, Number(pageInput.value) || 1));
        showDetail(pageInterval(ctx.verses, p), `Page ${p}`);
      };
      pageInput.onchange = update;
      update();
    }

    el.querySelector('#oral-start').onclick = () => {
      if (!scope) return;
      // Question tirée uniquement dans l'intervalle choisi.
      const lastStart = scope.endIdx - count;
      const startIdx = scope.startIdx + Math.floor(Math.random() * Math.max(1, lastStart - scope.startIdx + 1));
      const targetIdxs = Array.from({ length: count }, (_, k) => startIdx + 1 + k)
        .filter((i) => i <= scope.endIdx);
      startSession(el.querySelector('#oral-session'), ctx, {
        promptIdx: startIdx,
        targetIdxs,
        onDone: render,
      });
      el.querySelector('#oral-session').scrollIntoView({ behavior: 'smooth' });
    };
  }

  render();
}

// --- Session de récitation : écoute, enregistrement, correction ---

function startSession(el, ctx, { promptIdx, targetIdxs, onDone }) {
  const prompt = promptIdx !== null ? ctx.verses[promptIdx] : null;
  const targets = targetIdxs.map((i) => ctx.verses[i]);
  const expectedText = targets.map((v) => v.text).join(' ');

  let recorder = null;
  let recognition = null;
  let transcript = '';
  let audioUrl = null;
  let recording = false;

  el.innerHTML = `
    <div class="card">
      ${prompt ? `
        <p class="ref">Verset donné : ${ctx.chapters[prompt.s - 1].name} ${refOf(prompt)}</p>
        <div class="ar-text">${esc(prompt.text)}</div>
        <div class="btn-row">
          <button class="btn secondary" id="listen-prompt">Écouter</button>
        </div>` : ''}
      <p><strong>À réciter : ${prompt ? `après ${refOf(prompt)}, ` : ''}jusqu'à ${refOf(targets[targets.length - 1])}</strong>
      (${targets.length} verset${targets.length > 1 ? 's' : ''})</p>
      <button class="rec-btn" id="rec-btn" aria-label="Enregistrer">${MIC_SVG}</button>
      <p class="ref" id="rec-status" style="text-align:center">Touche le micro, récite, touche pour arrêter.</p>
      <div id="transcript" class="ar-text" style="font-size:22px"></div>
      <div id="session-result"></div>
      <div class="btn-row">
        <button class="btn secondary" id="reveal-btn">Voir la correction</button>
      </div>
    </div>`;

  const status = el.querySelector('#rec-status');
  const recBtn = el.querySelector('#rec-btn');
  const listenBtn = el.querySelector('#listen-prompt');
  if (listenBtn) listenBtn.onclick = () => new Audio(verseAudioUrl(prompt.global)).play();
  el.querySelector('#reveal-btn').onclick = () => showCorrection(false);

  recBtn.onclick = async () => {
    if (recording) { stopRecording(); return; }
    transcript = '';
    el.querySelector('#transcript').textContent = '';
    // Reconnaissance vocale arabe si l'appareil la propose.
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      recognition = new SR();
      recognition.lang = 'ar-SA';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        transcript = Array.from(event.results).map((r) => r[0].transcript).join(' ');
        el.querySelector('#transcript').textContent = transcript;
      };
      recognition.onerror = () => { /* on garde l'enregistrement seul */ };
      try { recognition.start(); } catch { recognition = null; }
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        audioUrl = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
        showCorrection(true);
      };
      recorder.start();
      recording = true;
      recBtn.classList.add('recording');
      recBtn.innerHTML = STOP_SVG;
      status.textContent = 'Enregistrement… récite, puis touche pour arrêter.';
    } catch {
      if (recognition) recognition.stop();
      status.textContent = 'Micro indisponible. Écoute la référence, récite à voix haute, puis « Voir la correction ».';
    }
  };

  function stopRecording() {
    recording = false;
    recBtn.classList.remove('recording');
    recBtn.innerHTML = MIC_SVG;
    if (recognition) recognition.stop();
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    else showCorrection(true);
  }

  async function showCorrection(fromRecording) {
    const box = el.querySelector('#session-result');
    const hasTranscript = transcript.trim().length > 0;
    const correction = hasTranscript ? correctRecitation(expectedText, transcript) : null;

    // Versets attendus en tajwid coloré + audio de référence, verset par verset.
    const expectedHtml = await Promise.all(targets.map(async (v) => {
      const tajweed = await loadVerseTajweed(v.s, v.a);
      return `<div class="sim-item">
        <div class="meta"><span class="ref">${ctx.chapters[v.s - 1].name} ${refOf(v)}</span>
        <button class="btn secondary" data-ref-audio="${v.global}">Écouter</button></div>
        <div class="ar-text">${tajweed ? tajweedHtml(tajweed) : esc(v.text)}</div>
      </div>`;
    }));

    box.innerHTML = `
      ${correction ? `<div class="big-score">${correction.score} %</div>
        ${correction.missed.length ? `<p>Oubliés ou remplacés : <span class="ar-text" style="font-size:22px">${esc(correction.missed.join('، '))}</span></p>` : '<p>Aucun mot oublié.</p>'}
        ${correction.added.length ? `<p>Ajoutés : <span class="ar-text" style="font-size:22px">${esc(correction.added.join('، '))}</span></p>` : ''}`
        : (fromRecording ? '<p class="ref">Pas de transcription sur cet appareil : compare ton enregistrement à la référence.</p>' : '')}
      ${audioUrl ? `<p class="ref">Ton enregistrement :</p><audio controls src="${audioUrl}"></audio>` : ''}
      <h3>Correction</h3>
      ${expectedHtml.join('')}
      <div class="btn-row">
        <button class="btn" id="rate-good">Je savais</button>
        <button class="btn secondary" id="rate-mid">Hésitation</button>
        <button class="btn secondary" id="rate-bad">À revoir</button>
      </div>`;

    box.querySelectorAll('[data-ref-audio]').forEach((b) => {
      b.onclick = () => new Audio(verseAudioUrl(Number(b.dataset.refAudio))).play();
    });

    const rate = (success) => {
      targets.forEach((v) => scheduleReview(refOf(v), success));
      if (onDone) onDone();
    };
    box.querySelector('#rate-good').onclick = () => rate(true);
    box.querySelector('#rate-mid').onclick = () => rate(false);
    box.querySelector('#rate-bad').onclick = () => rate(false);

    // Si la transcription est claire, on programme déjà les révisions.
    if (correction) {
      const success = correction.score >= 80;
      targets.forEach((v) => scheduleReview(refOf(v), success));
    }
  }
}
