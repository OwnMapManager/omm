// Przygotowuje folder www/ – to, co trafia do środka aplikacji na Androida.
//  • app/omm.html → www/index.html
//  • Leaflet z CDN (internet) zamieniony na kopię wbudowaną w aplikację (działa bez zasięgu)
//  • leaflet-rotate (obrót mapy w nawigacji, v64) – też kopia wbudowana
//  • dołączony rdzeń Capacitora (lib/capacitor.js) – dostęp do wtyczek: zapis plików, GPS w tle…
//  • numer wersji (np. APP_VER = 'v34') zapisany w www/version.txt – Gradle nadaje go plikowi APK
//  • skrypt aplikacji przeniesiony do osobnego pliku app.js i ścisła polityka CSP: przeglądarka
//    wykonuje tylko pliki z aplikacji (bez skryptów wpisanych w HTML), więc nawet gdyby jakiś
//    tekst z importowanego pliku trafił do strony jako HTML, nie uruchomi kodu (audyt v45, R01)
import {readFileSync, writeFileSync, mkdirSync, cpSync, rmSync} from 'node:fs';

const src = 'app/omm.html';
let html = readFileSync(src, 'utf8');
// 616: wersja do Google Play – OMM_SKLEP=1 (workflow sklep.yml); co się wtedy zmienia: patrz SKLEP w app/omm.html
const sklep = process.env.OMM_SKLEP === '1';
if (html.split('const SKLEP = false;').length !== 2) throw new Error('W ' + src + ' nie ma dokładnie jednego „const SKLEP = false;”');
if (sklep) html = html.replace('const SKLEP = false;', 'const SKLEP = true;');

const cdn = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
for (const f of ['leaflet.css', 'leaflet.js']) {
  if (!html.includes(cdn + f)) throw new Error(`W ${src} nie ma odnośnika do ${cdn + f}`);
  html = html.replaceAll(cdn + f, 'lib/leaflet/' + f);
}

// obrót mapy (v64): leaflet-rotate z CDN zamieniony na kopię wbudowaną (bez internetu, bez obcych adresów w CSP)
const rotCdn = 'https://cdn.jsdelivr.net/npm/leaflet-rotate@0.2.8/dist/leaflet-rotate.js';
if (!html.includes(rotCdn)) throw new Error('W ' + src + ' nie ma odnośnika do ' + rotCdn);
html = html.replace(rotCdn, 'lib/leaflet-rotate.js');

// rdzeń Capacitora wczytujemy przed skryptem aplikacji
const leafletTag = '<script src="lib/leaflet/leaflet.js"'; // (z atrybutem integrity – suma SRI pasuje też do kopii lokalnej)
if (!html.includes(leafletTag)) throw new Error('Brak znacznika ' + leafletTag);
html = html.replace(leafletTag, '<script src="lib/capacitor.js"></script>\n' + leafletTag);

// v113: skrypt startowy z <head> (wygląd i motyw od pierwszej klatki) → boot.js
const bootRx = /<script id="boot">([\s\S]*?)<\/script>/;
const bootM = html.match(bootRx);
if (!bootM) throw new Error('Brak skryptu startowego <script id="boot"> w ' + src);
html = html.replace(bootRx, '<script src="boot.js"></script>');

// skrypt aplikacji → app.js (dokładnie jeden wbudowany <script>; w HTML nie może być innych)
const inl = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (inl.length !== 1) throw new Error('Oczekiwano dokładnie jednego wbudowanego <script>, jest ' + inl.length);
const appJs = inl[0][1];
html = html.replace(inl[0][0], '<script src="app.js"></script>');
if (/\son[a-z]+\s*=\s*["']/i.test(html.replace(/<script[\s\S]*?<\/script>/g, '')))
  throw new Error('W HTML są atrybuty zdarzeń (on…=) – CSP bez unsafe-inline by je zablokowała');
// v111: + tiles.openfreemap.org (zieleń, v108), brouter.de i raw.githubusercontent.com (profil BRoutera, v110) –
// bez nich WebView blokował zapytania („Failed to fetch” w raporcie z telefonu)
// ścisła polityka treści dla aplikacji (wersja w app/omm.html jest łagodniejsza, bo ma skrypt w środku)
const TILES = [
  'https://mapy.geoportal.gov.pl',
  'https://integracja.gugik.gov.pl',
  'https://mapserver.bdl.lasy.gov.pl',
  'https://tile.openstreetmap.org',
  'https://tile.waymarkedtrails.org',
  ...(sklep ? [] : ['https://*.google.com']),
  'https://server.arcgisonline.com',
  // mapy „światowe” (v54)
  'https://tile.openmaps.fr',
  'https://*.tile-cyclosm.openstreetmap.fr',
  'https://tiles.maps.eox.at',
  'https://basemap.nationalmap.gov'
];
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob: https://sdi.gdos.gov.pl https://overpass-api.de https://overpass.private.coffee https://overpass.kumi.systems https://nominatim.openstreetmap.org https://services.gugik.gov.pl https://uldk.gugik.gov.pl https://routing.openstreetmap.de https://valhalla1.openstreetmap.de https://tiles.openfreemap.org https://brouter.de https://raw.githubusercontent.com https://api.met.no " +
    TILES.join(' '),
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-src 'none'",
  "child-src 'none'",
  "base-uri 'none'",
  "form-action 'none'"
].join('; ');
const cspRx = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/;
if (!cspRx.test(html)) throw new Error('Brak znacznika CSP w ' + src);
html = html.replace(cspRx, '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">');

const ver = appJs.match(/const APP_VER = 'v(\d+)'/);
if (!ver) throw new Error(`W ${src} nie ma stałej APP_VER = 'vNN'`);

rmSync('www', {recursive: true, force: true});
mkdirSync('www/lib', {recursive: true});
writeFileSync('www/index.html', html);
writeFileSync('www/boot.js', bootM[1]);
writeFileSync('www/app.js', appJs);
writeFileSync('www/version.txt', ver[1] + '\n');
cpSync('node_modules/leaflet/dist', 'www/lib/leaflet', {recursive: true});
cpSync('node_modules/@capacitor/core/dist/capacitor.js', 'www/lib/capacitor.js');
cpSync('node_modules/leaflet-rotate/dist/leaflet-rotate.js', 'www/lib/leaflet-rotate.js');
console.log(`www/ gotowe – OMM v${ver[1]}${sklep ? ' (Google Play)' : ''}`);
