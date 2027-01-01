// Non-régression : le texte coranique affiché est EXACTEMENT celui de
// l'API, sans balise, sans caractère inséré, sans découpage interne.
// Lance : node tests/test-texte-propre.mjs (connexion nécessaire)
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { cleanDisplayText } from '../public/js/logic.js';

const ZWJ = '‍';

// 1) Aucun code ne doit utiliser le champ balisé ni insérer de ZWJ.
for (const f of ['app.js', 'data.js', 'mushaf.js', 'similar.js', 'study.js', 'state.js', 'logic.js']) {
  const src = readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8');
  assert.ok(!src.includes('text_uthmani_tajweed'), `${f} utilise encore text_uthmani_tajweed`);
  assert.ok(!src.includes(ZWJ) && !src.includes('\\u200d'), `${f} insère encore un ZWJ`);
  assert.ok(!/tajweedHtml|loadVerseTajweed/.test(src), `${f} colore encore le texte`);
}
console.log('code : aucun champ balisé, aucun ZWJ, aucune coloration');

// 2) Mushaf : les mots affichés (text_qpc_hafs, joints par une espace,
//    médaillon exclu) = texte du verset de l'API, caractère pour caractère.
async function getJson(url) {
  const res = await fetch(url);
  assert.ok(res.ok, url);
  return res.json();
}
for (const [page, keys] of [[3, ['2:9', '2:10']], [550, ['60:6']]]) {
  const json = await getJson(
    `https://api.quran.com/api/v4/verses/by_page/${page}`
    + '?words=true&word_fields=text_qpc_hafs,char_type_name'
    + '&fields=text_qpc_hafs&per_page=50');
  for (const key of keys) {
    const verse = json.verses.find((v) => v.verse_key === key);
    assert.ok(verse, `${key} introuvable page ${page}`);
    const rendered = verse.words
      .filter((w) => w.char_type_name !== 'end')
      .map((w) => w.text_qpc_hafs)
      .join(' ');
    // Le texte API se termine par le numéro du verset : chez nous,
    // c'est le médaillon, donc on le retire de la comparaison.
    const apiText = verse.text_qpc_hafs.replace(/\s*[٠-٩]+$/, '');
    assert.equal(rendered, apiText, `${key} : texte rendu != texte API`);
    assert.ok(!/[<>]/.test(rendered) && !rendered.includes(ZWJ), `${key} : balise ou ZWJ`);
    console.log(`mushaf ${key} : identique à l'API (${rendered.length} caractères)`);
  }
}

// 3) Réponse / semblables / recherche : texte uthmani AlQuran Cloud
//    affiché tel quel (échappé HTML seulement) — aucune balise possible.
const uthmani = await getJson('https://api.alquran.cloud/v1/quran/quran-uthmani');
for (const [s, a] of [[60, 6], [2, 9], [2, 10]]) {
  const text = uthmani.data.surahs[s - 1].ayahs[a - 1].text;
  assert.ok(!/[<>]/.test(text) && !text.includes(ZWJ), `${s}:${a} contient balise/ZWJ`);
  console.log(`réponse ${s}:${a} : texte propre (${text.length} caractères)`);
}
// 4) Écrans d'étude (interrogation, réponse, semblables, recherche,
//    traduction, révisions) : même texte qpc_hafs que le mushaf, sans
//    les signes de pause/fin U+06D6–U+06DE (les « gros trous noirs »)
//    ni le numéro de fin. Hors ces marqueurs, identique à l'API.
const MARKERS = /[\u06d6-\u06de]/;
for (const key of ['59:2', '60:6', '2:9', '2:10']) {
  const json = await getJson(
    `https://api.quran.com/api/v4/verses/by_key/${key}?fields=text_qpc_hafs`);
  const apiText = json.verse.text_qpc_hafs;
  const shown = cleanDisplayText(apiText);
  assert.ok(!MARKERS.test(shown), `${key} : marqueur de pause/fin encore affiché`);
  assert.ok(!/[٠-٩]$/.test(shown), `${key} : numéro de fin encore affiché`);
  const expected = apiText.replace(/[\u06d6-\u06de]/g, '')
    .replace(/\s*[٠-٩]+$/, '').replace(/\s+/g, ' ').trim();
  assert.equal(shown, expected, `${key} : texte d'étude != API hors marqueurs`);
  console.log(`étude ${key} : aucun marqueur, identique à l'API hors marqueurs`);
}
// La cause des points noirs : 59:2 contient bien ces signes dans l'API.
const v592 = await getJson(
  'https://api.quran.com/api/v4/verses/by_key/59:2?fields=text_qpc_hafs');
const found = [...new Set([...v592.verse.text_qpc_hafs].filter((c) => MARKERS.test(c)))]
  .map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`);
assert.ok(found.length, '59:2 devrait contenir des signes de pause');
console.log(`59:2 : signes retirés ${found.join(', ')}`);

// 5) Même écriture partout : .ar-text utilise la police du mushaf.
const css = readFileSync(new URL('../public/css/style.css', import.meta.url), 'utf8');
assert.ok(/\.ar-text \{[^}]*'UthmanicHafs'/.test(css), '.ar-text sans police du mushaf');
assert.ok(/\.ar-text \{[^}]*direction: rtl/.test(css), '.ar-text sans RTL');
console.log('css : .ar-text en police du mushaf, RTL');
console.log('TOUT EST PROPRE');
