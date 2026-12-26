// Próba mapy offline na emulatorze (workflow „Próba na emulatorze”) – sterowanie WebView przez Playwright (_android).
import {_android} from 'playwright-core';
import {execSync} from 'child_process';

const PKG = 'io.github.ownmapmanager.omm',
  sh = c => execSync('adb shell ' + c, {encoding: 'utf8'}).trim(),
  czekaj = ms => new Promise(r => setTimeout(r, ms)),
  log = (...a) => console.log('PROBA', ...a);
let zle = 0;
const ok = (w, t) => (log(w ? 'OK  ' : 'ZLE ', t), w || zle++);
const [dev] = await _android.devices();
dev.setDefaultTimeout(60000);
log('Android', sh('getprop ro.build.version.release'), '· WebView', (sh('dumpsys webviewupdate').match(/Current WebView package[^\n]*/) || [''])[0]);
async function start() {
  sh('am force-stop ' + PKG);
  await czekaj(1000);
  sh(`am start -n ${PKG}/.MainActivity`);
  // stary WebView potrafi jeszcze chwilę być na liście – próbuj, aż trafi się żywy
  let p;
  for (let i = 0; ; i++)
    try {
      await czekaj(3000);
      p = await (await dev.webView({pkg: PKG})).page();
      await p.waitForFunction(() => typeof omDlg === 'function' && typeof map === 'object', null, {timeout: 40000});
      break;
    } catch (e) {
      if (i > 5) throw e;
    }
  await czekaj(4000);
  return p;
}
async function zrzut(n) {
  sh(`screencap -p /sdcard/z.png`);
  execSync('adb pull /sdcard/z.png /tmp/z.png && convert /tmp/z.png -resize 400x -quality 62 /tmp/z.jpg', {stdio: 'ignore'});
  const b = execSync('base64 -w0 /tmp/z.jpg', {encoding: 'utf8', maxBuffer: 1e8});
  for (let i = 0; i < b.length; i += 6000) console.log(`ZRZUT ${n} ${b.slice(i, i + 6000)}`);
}
const klik = (p, t) =>
  p.evaluate(t => {
    const b = [...document.querySelectorAll('.omreg button, .dbox button')].filter(b => b.textContent.trim().startsWith(t) && b.offsetWidth).pop();
    if (b) b.click();
    return !!b;
  }, t);
const okno = (p, nr) =>
  p.evaluate(n => {
    const c = [...document.querySelectorAll('.omreg')].find(c => c.querySelector('b').textContent === n);
    return c ? c.textContent : '';
  }, nr);
async function pobierz(p, nazwa, przerwij) {
  // przycisk „Pobierz” w karcie województwa; pytanie o sieć komórkową potwierdzane
  await p.waitForFunction(n => [...document.querySelectorAll('.omreg')].some(c => c.querySelector('b').textContent === n && /Pobierz/.test(c.textContent)), nazwa, {timeout: 60000});
  await p.evaluate(n => [...document.querySelectorAll('.omreg')].find(c => c.querySelector('b').textContent === n).querySelector('button').click(), nazwa);
  await czekaj(1500);
  if (!(await p.evaluate(() => !!OM_DL))) await klik(p, 'Pobierz'), await czekaj(500);
  const t0 = Date.now();
  let pierwszy = null;
  for (;;) {
    const s = await p.evaluate(() => OM_DL && {d: OM_DL.done, t: OM_DL.total});
    if (!s) break;
    if (pierwszy == null && s.d > 0) pierwszy = s.d;
    if (przerwij && s.d > przerwij) {
      await zrzut('postep');
      await klik(p, 'Przerwij');
      await czekaj(3000);
      return {przerwane: s.d};
    }
    if (Date.now() - t0 > 8 * 60000) throw new Error('za długo');
    await czekaj(150);
  }
  return {pierwszy, s: Math.round((Date.now() - t0) / 1000)};
}
const mapa = (p, la, lo, z, styl) =>
  p.evaluate(async ([la, lo, z, styl]) => {
    document.querySelectorAll('.dbox button').forEach(b => b.textContent.trim() === 'Zamknij' && b.click());
    localStorage.setItem('omm-off-styl', styl);
    map.setView([la, lo], z, {animate: false});
    OM_T.clear();
    if (curKey !== 'Mapa offline') setBase('Mapa offline');
    else omRedraw();
    const t = performance.now();
    await new Promise(r => {
      const f = () => (!curBase.isLoading() ? r() : setTimeout(f, 20));
      setTimeout(f, 80);
    });
    const ms = Math.round(performance.now() - t),
      cs = [...document.querySelectorAll('canvas.omt')],
      kol = new Set();
    cs.forEach(c => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 404) kol.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
    });
    return {ms, kafli: cs.length, kolorow: kol.size, pliki: (await omFiles()).map(r => r.id).join(), tur: OM_RT.map(r => r.id).join(), online: navigator.onLine};
  }, [la, lo, z, styl]);

let p = await start();
await p.evaluate(() => (localStorage.setItem('omm-tut', 'karty'), localStorage.setItem('omm-podpisy', '0'), localStorage.setItem('omm-lang', 'pl')));
await p.reload();
await p.waitForFunction(() => typeof omDlg === 'function' && typeof LANG === 'string' && LANG === 'pl', null, {timeout: 60000});
await czekaj(4000);
await p.evaluate(() => void omDlg());
await czekaj(9000);
log('okno po 9 s:', await p.evaluate(() => (document.querySelector('.omd') || {}).textContent || 'brak okna'));
log('spis:', await p.evaluate(async () => {
  const o = {online: navigator.onLine, wtyczki: [!!omPlug(), !!plug('CapacitorHttp')]};
  try {
    const r = await plug('CapacitorHttp').get({url: OM_SPIS, connectTimeout: 15000, readTimeout: 15000});
    Object.assign(o, {st: r.status, typ: typeof r.data, pocz: String(typeof r.data === 'string' ? r.data : JSON.stringify(r.data)).slice(0, 80), nagl: (r.headers || {})['Content-Type'] || (r.headers || {})['content-type']});
  } catch (e) {
    o.blad = String((e && e.message) || e);
  }
  return JSON.stringify(o);
}));
await zrzut('start');
const a = await pobierz(p, 'Łódzkie', 25e6);
ok(a.przerwane > 25e6, 'przerwane po ' + Math.round(a.przerwane / 1e6) + ' MB; okno: ' + (await okno(p, 'Łódzkie')));
const b = await pobierz(p, 'Łódzkie');
ok(b.pierwszy >= 20e6, 'wznowione od ' + Math.round(b.pierwszy / 1e6) + ' MB, dokończone w ' + b.s + ' s; okno: ' + (await okno(p, 'Łódzkie')));
const c = await pobierz(p, 'Śląskie');
await czekaj(1000);
ok(/W telefonie/.test(await okno(p, 'Śląskie')), 'śląskie w ' + c.s + ' s; okno: ' + (await okno(p, 'Śląskie')));
await zrzut('okno');
log('pliki:', sh(`run-as ${PKG} ls -la no_backup/mapy`).replace(/\n/g, ' | '));

await czekaj(15000); // WebView zapisuje localStorage z opóźnieniem
sh('cmd connectivity airplane-mode enable');
sh('svc wifi disable');
sh('svc data disable');
await czekaj(6000);
log('samolotowy:', sh('settings get global airplane_mode_on'), '·', (sh('dumpsys connectivity').match(/Active default network: \S+/) || ['?'])[0]);
p = await start(); // zimny start bez internetu
const siec = await p.evaluate(async () => {
  const t = performance.now();
  try {
    await fetch('https://tiles.openfreemap.org/planet', {cache: 'no-store'});
    return 'JEST';
  } catch (e) {
    return 'brak po ' + Math.round(performance.now() - t) + ' ms';
  }
});
ok(siec !== 'JEST', 'sieć: ' + siec);
for (const [n, la, lo, z, st] of [
  ['lodz', 51.842, 19.472, 15, 'zwykla'],
  ['marcinow', 51.7524, 18.8551, 14, 'turyst'],
  ['katowice', 50.2594, 19.0216, 15, 'zwykla'],
  ['beskidy', 49.6839, 19.0302, 13, 'turyst'],
  ['beskidy-topo', 49.6839, 19.0302, 15, 'topo'],
  ['granica', 50.985, 19.17, 12, 'zwykla'],
  ['daleko', 50.9, 19.2, 8, 'zwykla']
]) {
  const r = await mapa(p, la, lo, z, st);
  ok(r.kolorow > 12 && r.pliki === 'lodzkie,slaskie' && r.tur === 'lodzkie-tur,slaskie-tur', n + ' ' + JSON.stringify(r));
  await czekaj(700);
  await zrzut(n);
}
// v1.67 / v1.68: karta szlaku i układanie trasy – bez internetu (dojścia proste, profil z pobranej mapy)
await mapa(p, 49.6795, 19.0165, 13, 'turyst');
const k = await p.evaluate(async () => {
  const t = performance.now();
  await obTap({latlng: L.latLng(49.685, 18.998)});
  const id = 9893892;
  await obSzlak(id);
  return {tx: document.querySelector('.obk').innerText.replace(/\s+/g, ' ').slice(0, 200), ms: Math.round(performance.now() - t)};
});
ok(/Skrzyczne.*Szlak pieszy żółty.*(km|mi)/.test(k.tx), 'karta szlaku: ' + JSON.stringify(k));
await czekaj(700);
await zrzut('szlak');
// v1.69: miejsce z godzinami i las złożony z kafli – bez internetu
await mapa(p, 49.70645, 19.0132, 18, 'turyst'); // przy 17 ta ikona ustępuje miejsca sąsiednim
const m = await p.evaluate(async () => {
  const c = t => (document.querySelector('.obk') || {innerText: 'BRAK'}).innerText.replace(/\s+/g, ' ').slice(0, 200),
    o = {};
  await obTap({latlng: L.latLng(49.70645, 19.0132)});
  o.park = c();
  return o;
});
ok(/Parking Zbójnik.*(798|zbojnik)/.test(m.park), 'karta miejsca: ' + JSON.stringify(m));
await czekaj(700);
await zrzut('miejsce');
await p.evaluate(() => obClose());
await mapa(p, 49.7, 19.04, 14, 'turyst');
const las = await p.evaluate(async () => {
  const t = performance.now(),
    r = await obTlo({latlng: L.latLng(49.7, 19.04)});
  return {r, ms: Math.round(performance.now() - t), tx: (document.querySelector('.obk') || {innerText: 'BRAK'}).innerText.replace(/\s+/g, ' ').slice(0, 160)};
});
ok(las.r && /Las|Forest/.test(las.tx) && las.ms < 6000, 'las z kafli: ' + JSON.stringify(las));
await czekaj(700);
await zrzut('las');
await p.evaluate(() => obClose());
const g = await p.evaluate(async () => {
  await gtStart();
  GT.faza = 'trasa';
  GT.E = [{k: 'p', ll: [49.7158, 19.0318], nm: 'Szczyrk'}, {k: 's', id: 1599623, tap: [49.694, 19.02]}, {k: 'p', ll: [49.6845, 19.0302], nm: 'Skrzyczne', ele: 1257}, {k: 's', id: 1274539, tap: [49.6815, 19.0215]}, {k: 'p', ll: [49.6779, 19.0098], nm: 'Małe Skrzyczne', ele: 1211}, {k: 's', id: 9893892, tap: [49.685, 18.998]}];
  const t = performance.now();
  await gtLicz();
  gtPokaz();
  return {ms: Math.round(performance.now() - t), km: Math.round(GT.prof.len / 100) / 10, up: Math.round(GT.prof.up), seg: GT.seg.length, zTel: GT.seg.filter(q => q.t === 'x').every(q => q.tel === 1)};
});
ok(g.km > 11 && g.km < 17 && g.up > 650 && g.up < 950, 'trasa po szlakach bez sieci: ' + JSON.stringify(g));
const st = await p.evaluate(async () => {
  const t = performance.now(),
    s = () => [map.getZoom(), curBase._tileZoom, Object.values(curBase._tiles).filter(t => t.current && !t.loaded).length, !!map._animatingZoom].join('/'),
    o = [];
  for (let i = 0; i < 24; i++) {
    o.push(s());
    if (i > 3 && !curBase.isLoading() && curBase._tileZoom === Math.round(map.getZoom())) break;
    await new Promise(r => setTimeout(r, 500));
  }
  return {ms: Math.round(performance.now() - t), o};
});
ok(st.ms < 8000, 'mapa po dopasowaniu widoku: ' + JSON.stringify(st));
await czekaj(1000);
await zrzut('trasa');
// v1.70 (pkt 623, 624): prawdziwy gest Androida – przytrzymanie dodaje punkt, przeciąganie trasy nie zaznacza napisów
let gora = 0; // o tyle strona zaczyna się niżej niż ekran (pasek stanu)
try {
  sh('uiautomator dump /sdcard/u.xml');
  const m = sh('cat /sdcard/u.xml').match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]/);
  gora = m ? +m[2] : 0;
} catch (e) {}
const ekran = f =>
  p.evaluate(q => {
    const c = map.getContainer().getBoundingClientRect(),
      z = map.latLngToContainerPoint(q),
      k = devicePixelRatio;
    return [Math.round((c.left + z.x) * k), Math.round((c.top + z.y) * k)];
  }, f)
    .then(q => [q[0], q[1] + gora]);
const gest = async (a, b) => {
  sh(`input motionevent DOWN ${a[0]} ${a[1]}`);
  await czekaj(900);
  if (b)
    for (let i = 1; i <= 6; i++) {
      sh(`input motionevent MOVE ${Math.round(a[0] + ((b[0] - a[0]) * i) / 6)} ${Math.round(a[1] + ((b[1] - a[1]) * i) / 6)}`);
      await czekaj(60);
    }
  const e = b || a;
  sh(`input motionevent UP ${e[0]} ${e[1]}`);
  await czekaj(1500);
};
// v1.71 (pkt 625, 626): bez internetu – odcinki liczy telefon, a Szukaj zna miejsca z pobranej mapy
const sz = await p.evaluate(async () => {
  let t = performance.now();
  const S = await miSpis(),
    wczyt = Math.round(performance.now() - t);
  t = performance.now();
  const a = miSzukaj({q: 'skrzyczne', ile: 3}),
    b = miSzukaj({cat: vtCatFind('paczkomat'), ile: 5});
  const szuk = Math.round(performance.now() - t);
  SI_K.clear();
  t = performance.now();
  const r = await siTrasa([49.7158, 19.0318], [49.6845, 19.0302]);
  return {ile: S.map(q => q.n), wczyt, szuk, a: a.map(q => q.nm), b: b.map(q => q.nm), trasa: r && [r.kaf, r.wez, Math.round(performance.now() - t)], zTel: GT.seg.filter(q => q.t === 'x').every(q => q.tel === 1)};
});
ok(sz.ile[0] > 50000 && sz.a.length && sz.b.length === 5 && sz.trasa && sz.zTel, 'spis miejsc i trasa w telefonie bez internetu: ' + JSON.stringify(sz));
const cel = await p.evaluate(() => {
  const q = GT.seg.find(q => q.w === 'powrot') || GT.seg[0],
    c = q.p[q.p.length >> 1]; // v1.71: odcinek biegnie prawdziwą ścieżką, nie prosto
  GT.mini = true;
  gtKarta();
  map.setView([c[0] - 0.006, c[1]], 14, {animate: false});
  return c;
});
await czekaj(3000);
log('chwytam: ' + (await p.evaluate(c => JSON.stringify([gtHit(map.latLngToContainerPoint(c)), GT.seg.map(q => q.w || 's')]), cel)));
const A0 = await ekran(cel),
  n0 = await p.evaluate(() => GT.hist.length);
await gest(A0, [A0[0] + 260, A0[1] + 40]);
const ci = await p.evaluate(() => ({n: GT.hist.length, zazn: String(getSelection()), drag: !!GT.drag}));
// zmiana trasy = nowy krok cofania (punkt na trasie albo przejście na inny szlak)
ok(ci.n === n0 + 1 && !ci.zazn && !ci.drag, 'przeciąganie trasy palcem: ' + JSON.stringify([n0, ci, A0, gora]));
await zrzut('ciagniecie');
await p.evaluate(() => gtDalej());
await czekaj(1500);
const z0 = await p.evaluate(() => GT.Z.length),
  M0 = await p.evaluate(() => [map.getCenter().lat + 0.003, map.getCenter().lng - 0.006]);
await gest(await ekran(M0));
const pp = await p.evaluate(() => ({n: GT.Z.length, sh: GT.Z.filter(e => e.sh).length, zazn: String(getSelection())}));
ok(pp.n === z0 + 1 && !pp.zazn, 'przytrzymanie mapy – punkt pośredni: ' + JSON.stringify([z0, pp]));
await zrzut('zaznaczanie');
sh('cmd connectivity airplane-mode disable');
log(zle ? 'BŁĘDÓW: ' + zle : 'WSZYSTKO DZIAŁA');
await dev.close();
process.exit(zle ? 1 : 0);
