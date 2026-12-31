# Al Qouran 📖

App coranique PWA : mushaf de Médine page par page, versets semblables,
mémorisation guidée et interrogations orales.

## Lancer

```bash
./start.sh
```

Puis ouvre **http://localhost:3200** dans le navigateur.
Aucune dépendance à installer : HTML/CSS/JavaScript vanilla + un petit
serveur Node (`server.js`). Il faut juste Node.js.

## Ce que fait l'app

- **Lecture** : vrai mushaf de Médine (604 pages), page pleine hauteur,
  police KFGQPC HAFS Uthmanic Script (Complexe du Roi Fahd), couleurs de
  tajwid, basmala, médaillons de fin de verset. Balayage ou boutons pour
  tourner les pages, barre du bas : sourate | page | juz'.
- **Menu** (en haut à droite) : Lecture, Index (Sourates / Juz' /
  Hizb / Pages), Révisions, Mémorisation, Interrogation, Recherche,
  Traduction, Marquer le signet, Taille du texte, Couleurs du tajwid,
  Mode nuit. **A− / A+** (barre du haut et menu) agrandissent ou
  rétrécissent l'écriture de 80 % à 150 %, réglage sauvegardé.
- **Double-clic / double-toucher sur un verset ou un mot** : panneau
  Verset / Mot / Expression — tous les versets identiques et semblables
  dans le Coran, nuances surlignées mot à mot, aller au verset.
- **Mémorisation** : « Mon niveau » par juz', hizb ou intervalle de
  sourates (par nom ou numéro, ex. de 'Amma à An-Nas), plan quotidien,
  révisions espacées, série de constance.
- **Interrogation orale** : périmètre au choix (mon niveau, juz', hizb,
  sourate, page). Cliquer un juz' affiche son intervalle d'où à où et ses
  deux hizb. L'app donne un verset, tu récites la suite au micro, elle
  corrige mot à mot avec le tajwid coloré et l'audio de référence.
- **Révisions** : la liste du jour, avec écoute et récitation.

## Installer sur le téléphone (PWA)

L'installation (icône sur l'écran d'accueil) demande **HTTPS ou
localhost**. En local sur l'ordinateur, `http://localhost:3200` suffit
pour tester. Pour le téléphone, il faudra héberger l'app en HTTPS
(plus tard, inch'Allah), puis « Ajouter à l'écran d'accueil ».

## Hors ligne

Le premier lancement télécharge le texte du Coran (connexion nécessaire).
Ensuite, les données et les pages déjà ouvertes sont en cache sur
l'appareil : lecture et révisions possibles sans connexion.

## Structure du code

```
al-qouran/
├── server.js            Petit serveur local, sans dépendances
├── start.sh             ./start.sh pour lancer
├── public/
│   ├── index.html       La page unique de l'app
│   ├── manifest.webmanifest + icon.svg + sw.js   (PWA)
│   ├── css/style.css    Tous les styles
│   └── js/
│       ├── app.js       Navigation, menu burger, onglets
│       ├── mushaf.js    Rendu d'une page du mushaf
│       ├── similar.js   Panneau des versets semblables
│       ├── study.js     Mémorisation, révisions, interrogation
│       ├── data.js      Téléchargement + cache local (IndexedDB)
│       ├── state.js     Réglages et progression (localStorage)
│       └── logic.js     Logique pure : intervalles, ressemblances
└── tests/test-logic.mjs Tests avec les vraies données : npm test
```

## Sources des données

- Pages et lignes du mushaf, texte qpc_hafs, tajwid : API Quran.com v4.
- Texte uthmani complet, traduction française de Muhammad Hamidullah,
  métadonnées juz'/hizb/pages : AlQuran Cloud.
- Police du mushaf : KFGQPC HAFS Uthmanic Script, via le CDN de
  Quran Foundation.
- Audio de référence : CDN islamic.network (récitation d'Alafasy).

## Limites connues

- Premier lancement : connexion nécessaire pour télécharger le Coran.
- Correction de la récitation : transcription arabe par la reconnaissance
  vocale du navigateur quand l'appareil la propose (Chrome surtout).
  Sinon, enregistrement + comparaison à la référence + auto-notation.
  La correction porte sur les mots récités et les points de tajwid
  colorés, pas sur la qualité fine de la prononciation.
- Installation PWA : seulement en HTTPS ou localhost.
