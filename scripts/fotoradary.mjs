// v159 (pkt 569): baza fotoradarów Polski z OpenStreetMap dla OMM – uruchamiane co tydzień przez GitHub Actions
// (.github/workflows/fotoradary.yml), wynik na gałęzi „dane” jako fotoradary-pl.json (aplikacja pobiera go z
// raw.githubusercontent.com). Układ jak camFromOsm w app/omm.html:
//   {v: 1, t: 'RRRR-MM-DD', src: '© OpenStreetMap contributors (ODbL)', cam: [[lat, lon, limit, az?]], avg: [[lat, lon, lat, lon, limit]], red: [[lat, lon, az?]]}
// az (v161, pkt 581) – kierunek jazdy kontrolowanych aut w stopniach, tylko gdy OSM podaje „from” (starsze wersje OMM pomijają)
// limit 0 = brak w danych. Użycie: node scripts/fotoradary.mjs wynik.json
import fs from 'node:fs';

const SERWERY = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const Q =
  '[out:json][timeout:300];area["ISO3166-1"="PL"][admin_level=2]->.pl;' +
  '(node["highway"="speed_camera"](area.pl);)->.c;' +
  '(rel["type"="enforcement"]["enforcement"~"^(maxspeed|average_speed|traffic_signals)$"](area.pl);rel(bn.c)["type"="enforcement"];)->.r;' +
  '(.c;.r;node(r.r););out body;';

async function pobierz() {
  let ost;
  for (let runda = 0; runda < 3; runda++)
    for (const u of SERWERY) {
      try {
        const r = await fetch(u, {method: 'POST', body: 'data=' + encodeURIComponent(Q), headers: {'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'OMM-fotoradary (github.com/OwnMapManager/omm)'}});
        const tx = await r.text();
        if (!r.ok || tx.trimStart().startsWith('<')) {
          // Overpass zwraca błędy jako XML/HTML – pokaż treść (remark), żeby było wiadomo, co się stało
          const rm = (/<remark>([\s\S]*?)<\/remark>/.exec(tx) || /<p><strong[^>]*>([\s\S]*?)<\/p>/.exec(tx) || [, tx.slice(0, 300)])[1];
          throw new Error(u + ': HTTP ' + r.status + ' – ' + String(rm).replace(/\s+/g, ' ').trim().slice(0, 300));
        }
        const j = JSON.parse(tx);
        if (!j || !Array.isArray(j.elements)) throw new Error(u + ': brak elements');
        return j.elements;
      } catch (e) {
        ost = e;
        console.error('Nie wyszło:', e.message);
        await new Promise(r => setTimeout(r, 20000));
      }
    }
  throw ost;
}

const el = await pobierz();
const nodes = new Map(el.filter(e => e.type === 'node').map(e => [e.id, e]));
const sp = t => {
  const v = parseInt(t && t.maxspeed, 10);
  return v > 0 && v < 200 ? v : 0;
};
const r5 = v => Math.round(v * 1e5) / 1e5;
const kier = (a, b) => {
  const k = Math.PI / 180,
    dl = (b.lon - a.lon) * k,
    y = Math.sin(dl) * Math.cos(b.lat * k),
    x = Math.cos(a.lat * k) * Math.sin(b.lat * k) - Math.sin(a.lat * k) * Math.cos(b.lat * k) * Math.cos(dl);
  return Math.round(((Math.atan2(y, x) / k) + 360) % 360);
};
const dal = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180));
const cam = [],
  avg = [],
  red = [],
  seen = new Set();
for (const r of el.filter(e => e.type === 'relation')) {
  const t = r.tags || {},
    m = r.members || [],
    nd = role => m.filter(x => x.type === 'node' && x.role === role).map(x => nodes.get(x.ref)).filter(Boolean),
    az = q => {
      const a = nd('from')[0],
        b = nd('to')[0] || nd('force')[0] || q;
      return a && b && a !== b && dal(a, b) > 8 ? [kier(a, b)] : [];
    };
  if (t.enforcement === 'average_speed') {
    const f = nd('from')[0] || nd('device')[0],
      to = nd('to').slice(-1)[0] || nd('device').slice(-1)[0];
    if (f && to && f !== to) avg.push([r5(f.lat), r5(f.lon), r5(to.lat), r5(to.lon), sp(t)]);
    nd('device').forEach(n => seen.add(n.id));
  } else if (t.enforcement === 'traffic_signals') {
    // v160 (pkt 574): kamera na czerwone światło
    const f = nd('force')[0] || nd('device')[0];
    if (f) red.push([r5(f.lat), r5(f.lon), ...az(f)]);
    nd('device').forEach(n => seen.add(n.id));
  } else if (t.enforcement === 'maxspeed')
    nd('device').forEach(n => {
      if (!seen.has(n.id)) seen.add(n.id), cam.push([r5(n.lat), r5(n.lon), sp(t) || sp(n.tags), ...az(n)]);
    });
}
for (const n of nodes.values()) if (!seen.has(n.id) && n.tags && n.tags.highway === 'speed_camera') seen.add(n.id), cam.push([r5(n.lat), r5(n.lon), sp(n.tags)]);

if (cam.length < 300) throw new Error('Podejrzanie mało fotoradarów: ' + cam.length + ' – nie publikuję');
const out = {v: 1, t: new Date().toISOString().slice(0, 10), src: '© OpenStreetMap contributors (ODbL)', cam, avg, red};
fs.writeFileSync(process.argv[2] || 'fotoradary-pl.json', JSON.stringify(out));
console.log('Z kierunkiem: fotoradary', cam.filter(c => c.length > 3).length, 'na czerwone', red.filter(c => c.length > 2).length);
console.log('Fotoradary:', cam.length, 'odcinkowe:', avg.length, 'na czerwone:', red.length);
