// État sauvegardé sur l'appareil (localStorage) : réglages, niveau,
// plan de mémorisation, révisions espacées, série de constance.

const KEY = 'al-qouran-state-v1';

const defaults = {
  page: 1,
  bookmark: null, // page du signet
  tajwid: true, // couleurs de tajwid sur la page
  night: false,
  zoom: 1, // taille de l'écriture : 0.8 à 1.5, par pas de 0.1
  level: null, // { type, label, startIdx, endIdx, startRef, endRef, startPage, endPage }
  dailyNew: 5, // nouveaux versets par jour
  learned: [], // références "s:a" apprises
  reviews: {}, // "s:a" -> { due: 'AAAA-MM-JJ', interval: jours }
  streak: { last: null, count: 0 },
};

let state = load();

function load() {
  try {
    return { ...structuredClone(defaults), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return structuredClone(defaults);
  }
}

export function getState() { return state; }

export function saveState(patch = {}) {
  state = { ...state, ...patch };
  localStorage.setItem(KEY, JSON.stringify(state));
  return state;
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Marque un verset comme appris et programme sa première révision.
export function markLearned(ref) {
  const learned = state.learned.includes(ref) ? state.learned : [...state.learned, ref];
  const reviews = { ...state.reviews };
  if (!reviews[ref]) reviews[ref] = { due: addDays(today(), 1), interval: 1 };
  saveState({ learned, reviews });
  touchStreak();
}

// Après une révision ou une interrogation : réussite = intervalle doublé,
// erreur = retour demain. C'est la répétition espacée.
export function scheduleReview(ref, success) {
  const reviews = { ...state.reviews };
  const current = reviews[ref] || { interval: 1 };
  const interval = success ? Math.min(current.interval * 2, 60) : 1;
  reviews[ref] = { due: addDays(today(), interval), interval };
  saveState({ reviews });
  touchStreak();
}

// Révisions dues aujourd'hui (ou en retard).
export function dueReviews() {
  const t = today();
  return Object.entries(state.reviews)
    .filter(([, r]) => r.due <= t)
    .map(([ref]) => ref)
    .sort();
}

// Série de jours de constance.
export function touchStreak() {
  const t = today();
  if (state.streak.last === t) return;
  const yesterday = addDays(t, -1);
  const count = state.streak.last === yesterday ? state.streak.count + 1 : 1;
  saveState({ streak: { last: t, count } });
}
