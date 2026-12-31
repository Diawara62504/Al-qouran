// Tests de la logique avec les vraies données (API publiques).
// Lance : node tests/test-logic.mjs   (connexion nécessaire la première fois)

import assert from 'node:assert';
import {
  correctRecitation, findPhraseOccurrences, findSimilarVerses,
  hizbInterval, hizbsOfJuz, juzInterval, stripBasmala, wordsOf,
} from '../public/js/logic.js';

async function getJson(url) {
  const res = await fetch(url);
  assert.ok(res.ok, url);
  return res.json();
}

const [uthmani, metaRes] = await Promise.all([
  getJson('https://api.alquran.cloud/v1/quran/quran-uthmani'),
  getJson('https://api.alquran.cloud/v1/meta'),
]);
const meta = metaRes.data;

const verses = [];
for (const surah of uthmani.data.surahs) {
  for (const ayah of surah.ayahs) {
    const text = stripBasmala(surah.number, ayah.numberInSurah, ayah.text);
    verses.push({
      s: surah.number, a: ayah.numberInSurah, text,
      page: ayah.page, juz: ayah.juz, hizbQuarter: ayah.hizbQuarter,
      normWords: wordsOf(text),
    });
  }
}
assert.equal(verses.length, 6236, '6236 versets');

// Juz' 30 : de 'Amma (78:1, page 582) à An-Nas (114:6, page 604).
const juz30 = juzInterval(verses, meta, 30);
assert.equal(juz30.startRef, '78:1');
assert.equal(juz30.endRef, '114:6');
assert.equal(juz30.startPage, 582);
assert.equal(juz30.endPage, 604);
console.log('✓ juz\' 30 :', juz30.startRef, 'page', juz30.startPage, '→', juz30.endRef, 'page', juz30.endPage);

// Ses deux hizb : 59 et 60, qui se suivent sans trou.
assert.deepEqual(hizbsOfJuz(30), [59, 60]);
const h59 = hizbInterval(verses, meta, 59);
const h60 = hizbInterval(verses, meta, 60);
assert.equal(h59.startRef, '78:1');
assert.equal(h59.endIdx + 1, h60.startIdx);
assert.equal(h60.endRef, '114:6');
console.log('✓ hizb 59 :', h59.startRef, '→', h59.endRef, '| hizb 60 :', h60.startRef, '→', h60.endRef);

// Juz' 28 contient Al-Mumtahana page 549.
const juz28 = juzInterval(verses, meta, 28);
assert.equal(juz28.startRef, '58:1');
assert.ok(juz28.startPage <= 549 && 549 <= juz28.endPage);
console.log('✓ juz\' 28 :', juz28.startRef, '→', juz28.endRef, `(pages ${juz28.startPage}–${juz28.endPage})`);

// Refrain d'Ar-Rahman 55:13 : 30 autres occurrences identiques.
const idx5513 = verses.findIndex((v) => v.s === 55 && v.a === 13);
const similar = findSimilarVerses(verses, idx5513);
const identical = similar.filter((r) => r.identical);
assert.equal(identical.length, 30, `55:13 identiques : ${identical.length}`);
console.log('✓ 55:13 :', identical.length, 'versets identiques retrouvés');

// Expression « الرحمن الرحيم » : occurrences identiques retrouvées.
const phrase = findPhraseOccurrences(verses, ['الرحمن', 'الرحيم']);
assert.ok(phrase.exact.length >= 5);
console.log('✓ expression « الرحمن الرحيم » :', phrase.exact.length, 'occurrences');

// Correction d'une récitation avec un mot oublié.
const correction = correctRecitation(
  verses[verses.findIndex((v) => v.s === 112 && v.a === 1)].text,
  'قل هو الله',
);
assert.ok(correction.score < 100 && correction.missed.length >= 1);
console.log('✓ correction : score', correction.score, '% — oubliés :', correction.missed.join('، '));

console.log('\nTous les tests passent.');
