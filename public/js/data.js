// Données : téléchargement au premier lancement, puis cache local (IndexedDB).
// Sources : Quran.com v4 (pages/lignes du mushaf), AlQuran Cloud (texte complet,
// traduction française de Muhammad Hamidullah, métadonnées juz'/hizb/pages).

import { stripBasmala, wordsOf } from './logic.js';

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
export async function loadQuran(onProgress = () => {}) {
  onProgress('Texte du Coran…');
  const [uthmani, french, meta, chaptersRes] = await Promise.all([
    fetchJsonCached('quran-uthmani', `${API_CLOUD}/quran/quran-uthmani`),
    fetchJsonCached('quran-fr', `${API_CLOUD}/quran/fr.hamidullah`),
    fetchJsonCached('meta', `${API_CLOUD}/meta`),
    fetchJsonCached('chapters', `${API_QURAN_COM}/chapters?language=fr`),
  ]);

  const verses = [];
  uthmani.data.surahs.forEach((surah, si) => {
    surah.ayahs.forEach((ayah, ai) => {
      const text = stripBasmala(surah.number, ayah.numberInSurah, ayah.text);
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

// Une page du mushaf : versets avec mots, numéro de ligne, texte qpc_hafs et tajwid.
export async function loadPage(page) {
  const url = `${API_QURAN_COM}/verses/by_page/${page}`
    + '?words=true&word_fields=text_qpc_hafs,line_number,char_type_name,text_uthmani_tajweed'
    + '&fields=page_number,juz_number,hizb_number&per_page=50';
  const json = await fetchJsonCached(`page-${page}`, url);
  return json.verses;
}

// Texte d'un verset avec balises de tajwid (pour la correction d'interrogation).
export async function loadVerseTajweed(surah, ayah) {
  try {
    const json = await fetchJsonCached(
      `tajweed-${surah}-${ayah}`,
      `${API_QURAN_COM}/verses/by_key/${surah}:${ayah}?fields=text_uthmani_tajweed`,
    );
    return json.verse.text_uthmani_tajweed || null;
  } catch {
    return null; // sans connexion : on affichera le texte simple
  }
}

// Audio de référence d'un verset (récitation d'Alafasy, CDN islamic.network).
export function verseAudioUrl(globalNumber) {
  return `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalNumber}.mp3`;
}
