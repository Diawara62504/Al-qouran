// Logique pure : normalisation arabe, intervalles, ressemblances.
// Aucun accès au DOM ici, pour pouvoir tester avec Node (tests/).

export const BASMALA = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

// Noms usuels des 30 juz' (premier mot), pour chercher par nom.
export const JUZ_NAMES = [
  'Alif Lam Mim', 'Sayaqoul', 'Tilka ar-Rusul', 'Lan Tanalou', 'Wal-Muhsanat',
  'La Yuhibbullah', 'Wa Iza Samiou', 'Wa Law Annana', 'Qalal-Mala', "Wa'lamou",
  "Ya'taziroun", 'Wa Ma Min Dabbah', 'Wa Ma Oubarriou', 'Roubama', 'Soubhanallazi',
  'Qal Alam', 'Iqtaraba', 'Qad Aflaha', 'Wa Qalallazina', 'Amman Khalaqa',
  'Outlou Ma Ouhiya', 'Wa Man Yaqnout', 'Wa Mali', 'Faman Azlam', 'Ilayhi Youraddou',
  "Ha Mim", 'Qala Fama Khatboukoum', 'Qad Sami Allah', 'Tabarakallazi', "'Amma",
];

// Alias de recherche : 'Amma désigne le juz' 30, qui commence par An-Naba'.
export const ALIASES = { amma: 78, naba: 78, tabarak: 67, kahf: 18, yasin: 36, mulk: 67 };

// --- Normalisation ---

// Enlève voyelles et signes, unifie les lettres proches : pour comparer.
export function normalizeArabic(text) {
  return (text || '')
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function wordsOf(text) {
  const n = normalizeArabic(text);
  return n ? n.split(' ') : [];
}

// Normalise un nom latin pour la recherche (accents, apostrophes, voyelles doublées).
export function normalizeName(text) {
  return (text || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[''`-]/g, ' ')
    .replace(/([aeiou])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// Retire la basmala préfixée au premier verset (sauf Al-Fatiha et At-Tawba).
export function stripBasmala(surah, ayah, text) {
  if (ayah !== 1 || surah === 1 || surah === 9) return text;
  const words = text.split(' ');
  // La basmala fait 4 mots dans l'édition uthmani d'AlQuran Cloud.
  if (normalizeArabic(words.slice(0, 4).join(' ')) === normalizeArabic(BASMALA)) {
    return words.slice(4).join(' ');
  }
  return text;
}

// --- Intervalles juz' / hizb / sourate ---
// verses : tableau trié {s, a, page, ...} ; meta : références AlQuran Cloud.

export function refToIndex(verses, surah, ayah) {
  return verses.findIndex((v) => v.s === surah && v.a === ayah);
}

function intervalFrom(verses, startIdx, endIdx) {
  const start = verses[startIdx];
  const end = verses[endIdx];
  return {
    startIdx, endIdx,
    startRef: `${start.s}:${start.a}`, endRef: `${end.s}:${end.a}`,
    startPage: start.page, endPage: end.page,
    count: endIdx - startIdx + 1,
  };
}

// Intervalle d'un juz' (1..30) : du début du juz' à la veille du suivant.
export function juzInterval(verses, meta, juz) {
  const refs = meta.juzs.references;
  const start = refs[juz - 1];
  const startIdx = refToIndex(verses, start.surah, start.ayah);
  const endIdx = juz < 30
    ? refToIndex(verses, refs[juz].surah, refs[juz].ayah) - 1
    : verses.length - 1;
  return { ...intervalFrom(verses, startIdx, endIdx), juz, name: JUZ_NAMES[juz - 1] };
}

// Intervalle d'un hizb (1..60) : un hizb = 4 quarts (rub') dans les métadonnées.
export function hizbInterval(verses, meta, hizb) {
  const quarters = meta.hizbQuarters.references;
  const start = quarters[(hizb - 1) * 4];
  const startIdx = refToIndex(verses, start.surah, start.ayah);
  const endIdx = hizb < 60
    ? refToIndex(verses, quarters[hizb * 4].surah, quarters[hizb * 4].ayah) - 1
    : verses.length - 1;
  return { ...intervalFrom(verses, startIdx, endIdx), hizb };
}

export function surahInterval(verses, surah) {
  const startIdx = verses.findIndex((v) => v.s === surah);
  let endIdx = startIdx;
  while (endIdx + 1 < verses.length && verses[endIdx + 1].s === surah) endIdx++;
  return { ...intervalFrom(verses, startIdx, endIdx), surah };
}

export function pageInterval(verses, page) {
  const startIdx = verses.findIndex((v) => v.page === page);
  let endIdx = startIdx;
  while (endIdx + 1 < verses.length && verses[endIdx + 1].page === page) endIdx++;
  return { ...intervalFrom(verses, startIdx, endIdx), page };
}

// Les deux hizb d'un juz'.
export function hizbsOfJuz(juz) {
  return [juz * 2 - 1, juz * 2];
}

// --- Ressemblances entre versets ---

// Plus longue sous-séquence commune (mots), pour le score et le surlignage.
export function lcs(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const commonA = new Set();
  const commonB = new Set();
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { commonA.add(i); commonB.add(j); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return { length: dp[0][0], commonA, commonB };
}

// Score de ressemblance 0..1 entre deux listes de mots normalisés.
export function similarity(aWords, bWords) {
  if (!aWords.length || !bWords.length) return 0;
  if (aWords.join(' ') === bWords.join(' ')) return 1;
  const { length } = lcs(aWords, bWords);
  return (2 * length) / (aWords.length + bWords.length);
}

// Versets identiques/semblables à un verset donné, dans tout le Coran.
export function findSimilarVerses(verses, targetIdx, limit = 60) {
  const target = verses[targetIdx];
  const tWords = target.normWords || wordsOf(target.text);
  const results = [];
  verses.forEach((v, idx) => {
    if (idx === targetIdx) return;
    const vWords = v.normWords || wordsOf(v.text);
    // Pré-filtre rapide : au moins un mot commun hors mots très courts.
    const score = similarity(tWords, vWords);
    if (score >= 0.45) results.push({ idx, score, identical: score === 1 });
  });
  results.sort((x, y) => y.score - x.score || x.idx - y.idx);
  return results.slice(0, limit);
}

// Occurrences d'un mot (forme exacte normalisée) + formes proches.
export function findWordOccurrences(verses, word, limit = 80) {
  const target = normalizeArabic(word);
  const exact = [];
  const near = [];
  verses.forEach((v, idx) => {
    const ws = v.normWords || wordsOf(v.text);
    ws.forEach((w, pos) => {
      if (w === target) exact.push({ idx, pos });
      else if (Math.abs(w.length - target.length) <= 1 && editDistance(w, target) === 1) {
        near.push({ idx, pos, form: w });
      }
    });
  });
  return { exact: exact.slice(0, limit), near: near.slice(0, limit), totalExact: exact.length };
}

// Occurrences d'une expression : identiques, et à un mot près (confusions).
export function findPhraseOccurrences(verses, phraseWords, limit = 60) {
  const phrase = phraseWords.map(normalizeArabic).filter(Boolean);
  const exact = [];
  const oneOff = [];
  if (!phrase.length) return { exact, oneOff };
  verses.forEach((v, idx) => {
    const ws = v.normWords || wordsOf(v.text);
    for (let i = 0; i + phrase.length <= ws.length; i++) {
      let diffs = 0;
      for (let k = 0; k < phrase.length; k++) if (ws[i + k] !== phrase[k]) diffs++;
      if (diffs === 0) exact.push({ idx, pos: i });
      else if (diffs === 1 && phrase.length >= 2) oneOff.push({ idx, pos: i });
    }
  });
  return { exact: exact.slice(0, limit), oneOff: oneOff.slice(0, limit) };
}

export function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1, dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[a.length][b.length];
}

// Correction d'une récitation : compare les mots attendus et les mots dits.
export function correctRecitation(expectedText, spokenText) {
  const expected = wordsOf(expectedText);
  const spoken = wordsOf(spokenText);
  const { commonA, commonB, length } = lcs(expected, spoken);
  return {
    expected, spoken, commonA, commonB,
    score: expected.length ? Math.round((length / expected.length) * 100) : 0,
    missed: expected.filter((_, i) => !commonA.has(i)),
    added: spoken.filter((_, i) => !commonB.has(i)),
  };
}

// Chiffres arabes orientaux pour les médaillons (١٢٣…).
export function arabicNumber(n) {
  return String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
}
