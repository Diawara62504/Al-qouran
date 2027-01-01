// Données : téléchargement au premier lancement, puis cache local (IndexedDB).
// Sources : Quran.com v4 (pages/lignes du mushaf), AlQuran Cloud (texte complet,
// traduction française de Muhammad Hamidullah, métadonnées juz'/hizb/pages).

import { cleanDisplayText, stripBasmala, wordsOf } from './logic.js';

const API_QURAN_COM = 'https://api.quran.com/api/v4';
const API_CLOUD = 'https://api.alquran.cloud/v1';

// --- Petit cache clé/valeur dans IndexedDB ---
function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('al-qouran', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function kvGet(key) {
  const db = await openDb();
  return new Promise((resolve) => {
    const req = db.transaction('kv').objectStore('kv').get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => resolve(null);
  });
}

async function kvSet(key, value) {
  const db = await openDb();
  return new Promise((resolve) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(value, key);
    tx.oncomplete = resolve;
    tx.onerror = resolve;
  });
}

// Télécharge un JSON, avec cache local : hors ligne après le premier chargement.
async function fetchJsonCached(cacheKey, url) {
  const cached = await kvGet(cacheKey);
  if (cached) return cached;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  await kvSet(cacheKey, json);
  return json;
}

// Charge tout le Coran : versets, sourates, métadonnées.
// Renvoie { verses, chapters, meta } ; lève une erreur si premier lancement sans connexion.
// Texte du mushaf (qpc_hafs, Quran.com) pour les 6 236 versets :
// même écriture partout (mushaf, interrogation, semblables, recherche,
// traduction, révisions). Chargé par juz' (30 requêtes), puis en cache.
async function loadQpcTexts() {
  const cached = await kvGet('quran-qpc-v16');
  if (cached) return cached;
  const parts = await Promise.all(
    Array.from({ length: 30 }, (_, i) => i + 1).map(async (juz) => {
      const res = await fetch(
        `${API_QURAN_COM}/verses/by_juz/${juz}?fields=text_qpc_hafs&per_page=600`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()).verses;
    }));
  const map = {};
  parts.flat().forEach((v) => { map[v.verse_key] = cleanDisplayText(v.text_qpc_hafs); });
  await kvSet('quran-qpc-v16', map);
  return map;
}

export async function loadQuran(onProgress = () => {}) {
  onProgress('Texte du Coran…');
  const [uthmani, french, meta, chaptersRes, qpcTexts] = await Promise.all([
    fetchJsonCached('quran-uthmani', `${API_CLOUD}/quran/quran-uthmani`),
    fetchJsonCached('quran-fr', `${API_CLOUD}/quran/fr.hamidullah`),
    fetchJsonCached('meta', `${API_CLOUD}/meta`),
    fetchJsonCached('chapters', `${API_QURAN_COM}/chapters?language=fr`),
    // Repli : texte uthmani nettoyé si Quran.com est injoignable.
    loadQpcTexts().catch(() => null),
  ]);

  const verses = [];
  uthmani.data.surahs.forEach((surah, si) => {
    surah.ayahs.forEach((ayah, ai) => {
      const text = qpcTexts?.[`${surah.number}:${ayah.numberInSurah}`]
        || cleanDisplayText(stripBasmala(surah.number, ayah.numberInSurah, ayah.text));
      verses.push({
        s: surah.number,
        a: ayah.numberInSurah,
        global: ayah.number, // numéro 1..6236, sert pour l'audio
        text,
        fr: french.data.surahs[si].ayahs[ai].text,
        page: ayah.page,
        juz: ayah.juz,
        hizbQuarter: ayah.hizbQuarter,
        normWords: wordsOf(text),
      });
    });
  });

  const chapters = chaptersRes.chapters.map((c) => ({
    id: c.id,
    name: c.name_simple,
    nameArabic: c.name_arabic,
    nameFr: c.translated_name?.name || '',
    versesCount: c.verses_count,
    pages: c.pages,
    bismillahPre: c.bismillah_pre,
  }));

  return { verses, chapters, meta: meta.data };
}

// Une page du mushaf : versets avec mots, texte qpc_hafs tel quel.
export async function loadPage(page) {
  const url = `${API_QURAN_COM}/verses/by_page/${page}`
    + '?words=true&word_fields=text_qpc_hafs,line_number,char_type_name'
    + '&fields=page_number,juz_number,hizb_number&per_page=50';
  const json = await fetchJsonCached(`page-v16-${page}`, url);
  return json.verses;
}

// Audio de référence d'un verset (récitation d'Alafasy, CDN islamic.network).
export function verseAudioUrl(globalNumber) {
  return `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalNumber}.mp3`;
}
