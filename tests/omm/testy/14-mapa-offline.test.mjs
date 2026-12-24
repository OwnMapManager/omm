// v164 (pkt 595): mapa offline – odczyt PMTiles, rysowanie trzech wyglądów (v1.67), brak danych, okno pobierania, wydruk.
// Dane: wycinek prawdziwego pliku łódzkiego (Łagiewniki, zoom 6–14), © OpenStreetMap contributors (ODbL), © OpenMapTiles.
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {sprawdz} from '../srodowisko.mjs';

const PLIK = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../dane/mapa-probka.pmtiles'));
// druga część mapy (v1.67): szlaki, rzeki i wysokości tego samego miejsca (scripts/tur.py; teren GEDTM30, CC BY 4.0)
const TUR = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../dane/tur-probka.pmtiles'));
const czekaj = ms => new Promise(r => setTimeout(r, ms));
async function otworz(page, url, init) {
  await page.addInitScript(() => localStorage.setItem('omm-tut', 'karty'));
  if (init) await page.addInitScript(init);
  await page.goto(url);
  await czekaj(2500);
}
const wgraj = page =>
  page.evaluate(b64 => {
    const s = atob(b64);
    OM_P = {
      list: async () => ({maps: [{id: 'lodzkie', bytes: s.length, at: 1}], free: 9e9}),
      read: async o => ({data: btoa(s.slice(o.offset, o.offset + o.length))}),
      remove: async () => {},
      cancel: async () => {}
    };
    OM_R = null;
  }, PLIK.toString('base64'));
const wgrajTur = page =>
  page.evaluate(
    ([a, b]) => {
      const D = {lodzkie: atob(a), 'lodzkie-tur': atob(b)};
      OM_P = {list: async () => ({maps: Object.keys(D).map(id => ({id, bytes: D[id].length}))}), read: async o => ({data: btoa(D[o.id].slice(o.offset, o.offset + o.length))}), remove: async () => {}, cancel: async () => {}};
      omReset();
      localStorage.setItem('omm-off-styl', 'turyst');
      map.setView([51.842, 19.472], 15, {animate: false});
      setBase('Mapa offline');
    },
    [PLIK.toString('base64'), TUR.toString('base64')]
  );
const kafle = page =>
  page.evaluate(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    for (let i = 0; i < 100 && (i < 3 || curBase.isLoading()); i++) await w(50);
    await w(100);
  });

export const testy = {
  async 'odczyt pliku: katalog dwupoziomowy, kafel z nazwami, brak kafla = null'({page, url}) {
    await otworz(page, url);
    await wgraj(page);
    const r = await page.evaluate(async () => {
      const o = {ids: [pmId(0, 0, 0), pmId(1, 0, 0), pmId(1, 0, 1), pmId(1, 1, 1), pmId(1, 1, 0), pmId(2, 0, 0)]},
        n = 2 ** 14,
        x = Math.floor(((19.472 + 180) / 360) * n),
        y = Math.floor(((1 - Math.asinh(Math.tan((51.842 * Math.PI) / 180)) / Math.PI) / 2) * n),
        T = await omData(14, x, y);
      o.war = Object.keys(T).filter(k => k !== '_lb').length;
      o.ul = (T.transportation_name || []).map(f => f.p.name);
      o.nr = (T.housenumber || []).length;
      o.brak = await omLocal(14, x + 40, y);
      return o;
    });
    sprawdz(r.ids.join() === '0,1,2,3,4,5', 'krzywa Hilberta: ' + r.ids);
    sprawdz(r.war > 6 && r.ul.includes('Okólna') && r.nr > 3 && r.brak.length === 0, JSON.stringify(r));
  },
  async 'granica województw: środek z telefonu, skraj z internetu, bez sieci kawałki z obu plików'({page, url}) {
    await otworz(page, url);
    await wgraj(page);
    const r = await page.evaluate(async () => {
      const n = 2 ** 14,
        x = Math.floor(((19.472 + 180) / 360) * n),
        y = Math.floor(((1 - Math.asinh(Math.tan((51.842 * Math.PI) / 180)) / Math.PI) / 2) * n),
        o = {net: 0},
        P1 = OM_P,
        meta = g => omMetaSet({lodzkie: {sha256: 'a', data: '2026-12-22', bajty: 1, granica: g}}),
        ile = T => T.transportation.length;
      OM_P = {...P1, list: async () => ({maps: [{id: 'lodzkie'}, {id: 'slaskie'}]})};
      let siec = null;
      omNet = async () => (o.net++, siec);
      const jeden = ile(omParse((await omLocal(14, x, y))[0].u));
      // cały kafel w województwie – bez pytania sieci
      meta([[19, 51.5], [20, 51.5], [20, 52], [19, 52], [19, 51.5]]);
      OM_T.clear();
      o.srodek = ile(await omData(14, x, y)) / jeden;
      o.n1 = o.net;
      // granica przecina kafel, sieci nie ma – suma kawałków
      meta([[19, 51.5], [19.472, 51.5], [19.472, 52], [19, 52], [19, 51.5]]);
      OM_T.clear();
      o.skraj = ile(await omData(14, x, y)) / jeden;
      o.n2 = o.net;
      // z siecią – cały kafel z internetu
      siec = (await omLocal(14, x, y))[0].u;
      OM_T.clear();
      o.zsieci = ile(await omData(14, x, y)) / jeden;
      return o;
    });
    sprawdz(r.srodek === 1 && r.n1 === 0 && r.skraj === 2 && r.n2 === 1 && r.zsieci === 1, JSON.stringify(r));
  },
  async 'trzy wyglądy, dzień i noc: las i droga w swoich kolorach, bez filtra nocnego'({page, url}) {
    await otworz(page, url);
    await wgraj(page);
    for (const noc of [0, 1])
      for (const s of ['zwykla', 'turyst', 'topo']) {
        await page.evaluate(
          ([s, noc]) => {
            localStorage.setItem('omm-off-styl', s);
            localStorage.setItem('omm-motyw', noc ? 'ciemny' : 'jasny');
            localStorage.setItem('omm-mapa-noc', noc ? 'ciemna' : 'nie');
            nightUpd();
            map.setView([51.842, 19.472], 15, {animate: false});
            setBase('Mapa offline');
          },
          [s, noc]
        );
        await kafle(page);
        const r = await page.evaluate(
          ([s, noc]) => {
            const K = OM_K[s][noc],
              ile = {},
              hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join();
            let n = 0;
            document.querySelectorAll('canvas.omt').forEach(c => {
              n++;
              const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
              for (let i = 0; i < d.length; i += 16) {
                const k = d[i] + ',' + d[i + 1] + ',' + d[i + 2];
                ile[k] = (ile[k] || 0) + 1;
              }
            });
            return {n, las: ile[hx(K.wood)] || 0, dr: ile[hx(K.sec)] || 0, woda: ile[hx(K.water)] || 0, f: getComputedStyle(document.querySelector('canvas.omt')).filter};
          },
          [s, noc]
        );
        sprawdz(r.n > 5 && r.las > 2000 && r.dr > 100 && r.woda > 100 && r.f === 'none', s + '/' + noc + ': ' + JSON.stringify(r));
      }
  },
  async 'miejsce niepobrane bez internetu: napis zamiast błędu; start z mapą offline działa'({page, url}) {
    const bledy = [];
    page.on('pageerror', e => bledy.push(e.message));
    await otworz(page, url, () => localStorage.setItem('mapa-base', 'Mapa offline'));
    const r = await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      omNet = async () => null;
      OM_T.clear();
      return {k: curKey, w: await omTile(c, {x: 9000, y: 5400, z: 14}, 1), g: document.querySelectorAll('#sklchips .sklchip').length};
    });
    sprawdz(r.k === 'Mapa offline' && r.w === false && r.g > 3 && !bledy.length, JSON.stringify([r, bledy]));
  },
  async 'menu i okno: wybór wyglądu, pobieranie z postępem, nowsza wersja, usuwanie'({page, url}) {
    await otworz(page, url);
    await wgraj(page);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {},
        S = {id: 'lodzkie', bajty: 113e6, sha256: 'b'.repeat(64), data: '2026-12-22'},
        tx = () => [...document.querySelectorAll('.omreg button')].map(b => b.textContent.trim()).join('|');
      setBase('Mapa offline');
      buildBMenu();
      const b = [...document.querySelectorAll('.omst button')];
      o.styl = b.map(x => x.textContent.trim()).join();
      b[1].click();
      o.zap = localStorage.getItem('omm-off-styl');
      o.dawne = ['spokoj', 'slonce', 'x'].map(v => (localStorage.setItem('omm-off-styl', v), omSty())).join();
      omSpis = async () => [S];
      let em = null,
        koniec = null,
        jest = false;
      const rd = OM_P.read;
      OM_P = {
        read: rd,
        list: async () => ({maps: jest ? [{id: 'lodzkie', bytes: 113e6}] : []}),
        addListener: async (n, f) => ((em = f), {remove() {}}),
        download: q => ((o.q = q), new Promise(r => (koniec = r))),
        remove: async () => void (jest = false)
      };
      omDlg();
      await w(100);
      o.przed = tx();
      document.querySelector('.omreg .okb').click();
      await w(50);
      em({id: 'lodzkie', done: 56.5e6, total: 113e6, check: false});
      await w(20);
      o.w = document.querySelector('.ompr i').style.width;
      o.trwa = tx();
      jest = true;
      koniec({});
      await w(100);
      o.po = tx();
      o.meta = omMeta().lodzkie.data;
      S.sha256 = 'c'.repeat(64);
      OM_DRAW();
      await w(50);
      o.now = tx();
      // v1.67: druga część mapy (szlaki i teren) – sama, gdy podkład jest aktualny; razem, gdy nie ma niczego
      S.sha256 = 'b'.repeat(64);
      S.tur = {bajty: 6e6, sha256: 'd'.repeat(64)};
      OM_DRAW();
      await w(50);
      o.tur = tx();
      const qs = [];
      let dwa = false;
      OM_P.list = async () => ({maps: jest ? [{id: 'lodzkie', bytes: 113e6}, ...(dwa ? [{id: 'lodzkie-tur', bytes: 6e6}] : [])] : []});
      OM_P.download = async q => (qs.push(q.id), q.id === 'lodzkie' ? (jest = true) : (dwa = true), {});
      const us = [];
      OM_P.remove = async q => void us.push(q.id);
      await omGet(S);
      await w(50);
      o.q1 = qs.splice(0).join();
      o.poTur = tx();
      o.ile = document.querySelector('.omreg small').textContent;
      jest = dwa = false;
      omMetaSet({});
      await omGet(S);
      await w(50);
      o.q2 = qs.join();
      o.meta2 = omMeta().lodzkie.tur[0];
      [...document.querySelectorAll('.omreg button')].find(b => b.textContent.trim() === 'Usuń').click();
      await w(80);
      [...document.querySelectorAll('.dback:last-of-type .db button, .dback .db button')].filter(b => b.textContent.trim() === 'Usuń').pop().click();
      await w(150);
      o.us = us.join();
      o.kopia = JSON.stringify(settingsObj()).includes('omm-mapy-off');
      return o;
    });
    sprawdz(r.styl === 'Turystyczna,Topograficzna,Zwykła' && r.zap === 'topo' && r.dawne === 'zwykla,topo,turyst', JSON.stringify(r));
    sprawdz(r.przed === 'Pobierz' && r.trwa === 'Przerwij' && r.w === '50%' && r.q.sha256[0] === 'b' && r.q.bytes === 113e6, JSON.stringify(r));
    sprawdz(r.po === 'Usuń' && r.meta === '2026-12-22' && /^Pobierz nowszą \(108 MB\)\|Usuń$/.test(r.now) && !r.kopia, JSON.stringify(r));
    sprawdz(/^Dociągnij szlaki i poziomice \(6 MB\)\|Usuń$/.test(r.tur) && r.q1 === 'lodzkie-tur' && r.poTur === 'Usuń' && /113 MB/.test(r.ile), JSON.stringify(r));
    sprawdz(r.q2 === 'lodzkie,lodzkie-tur' && r.meta2 === 'd' && r.us === 'lodzkie,lodzkie-tur', JSON.stringify(r));
  },
  async 'podkład się nie wczytuje, a mapa jest w telefonie – podpowiedź raz, nie w nawigacji'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(() => {
      const o = {n: 0};
      toastAct = (a, b, f) => (o.n++, (o.t = b), (o.f = f));
      const zle = k => {
        curBase.fire('tileload', {});
        for (let i = 0; i < k; i++) curBase.fire('tileerror', {});
        return o.n;
      };
      OM_HINT = 0;
      omMetaSet({});
      o.bez = zle(6);
      omMetaSet({lodzkie: {}});
      o.malo = zle(3);
      o.jest = zle(5);
      o.znow = zle(5);
      o.f();
      o.k = curKey;
      return o;
    });
    sprawdz(r.bez === 0 && r.malo === 0 && r.jest === 1 && r.znow === 1 && r.k === 'Mapa offline', JSON.stringify(r));
  },
  async 'wydruk i filmy rysują mapę offline'({page, url}) {
    await otworz(page, url);
    await wgraj(page);
    const r = await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = c.height = 300;
      const x = c.getContext('2d'),
        p = map.project([51.842, 19.472], 16),
        q = await drawTiles(x, BASES['Mapa offline'], 16, Math.round(p.x - 150), Math.round(p.y - 150), 300, 300, 1, () => {}),
        d = x.getImageData(0, 0, 300, 300).data,
        s = new Set();
      for (let i = 0; i < d.length; i += 4) s.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
      return {bad: q.bad, n: q.n, kol: s.size};
    });
    sprawdz(r.n >= 4 && r.bad === 0 && r.kol > 30, JSON.stringify(r));
  },
  // v1.67 (pkt 617): szlaki, poziomice i rzeźba terenu liczone w telefonie; wygląd Zwykła bez szlaków
  async 'szlaki, wysokości, poziomice i cieniowanie z pliku „tur”'({page, url}) {
    const bledy = [];
    page.on('pageerror', e => bledy.push(e.message));
    await otworz(page, url);
    await wgrajTur(page);
    await kafle(page);
    const r = await page.evaluate(async () => {
      const n = 2 ** 14,
        x = Math.floor(((19.472 + 180) / 360) * n),
        y = Math.floor(((1 - Math.asinh(Math.tan((51.842 * Math.PI) / 180)) / Math.PI) / 2) * n),
        X = await tuDane(14, x, y),
        P = tuPoz(X, 14, y, 15),
        P14 = tuPoz(X, 14, y, 14),
        g = X.G,
        blad = P.flatMap(([l, L]) => L.map(q => {
          // punkt poziomicy leży na swojej wysokości (między węzłami siatki)
          const i = Math.min(X.N - 1, Math.floor((q[0] / 4096) * X.N)),
            j = Math.min(X.N - 1, Math.floor((q[1] / 4096) * X.N)),
            k = (j + 1) * (X.N + 3) + i + 1,
            v = [g[k], g[k + 1], g[k + X.N + 3], g[k + X.N + 4]];
          return l < Math.min(...v) - 0.01 || l > Math.max(...v) + 0.01 ? 1 : 0;
        })).reduce((a, b) => a + b, 0),
        kol = () => {
          const s = new Set();
          document.querySelectorAll('canvas.omt').forEach(c => {
            const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            for (let i = 0; i < d.length; i += 4) if (d[i] < 60 && d[i + 1] > 85 && d[i + 1] < 115 && d[i + 2] > 180) s.add(i); // niebieski szlak
          });
          return s.size;
        },
        o = {tur: OM_RT.length, baza: (await omFiles()).length, t: X.t.length, kolory: [...new Set(X.t.flatMap(t => t.k))].sort().join(), h: [Math.min(...g), Math.max(...g)].map(Math.round), n: P.length, n14: P14.length, poziomy: [...new Set(P.map(p => p[0]))].every(l => l % 10 === 0), blad, cien: !!tuCien(X, 14, y)};
      o.szlak = kol();
      localStorage.setItem('omm-off-styl', 'zwykla');
      omRedraw();
      return o;
    });
    await kafle(page);
    sprawdz(r.tur === 1 && r.baza === 1 && r.t > 3 && /blue/.test(r.kolory) && r.h[0] > 150 && r.h[1] < 290 && r.h[1] - r.h[0] > 10, JSON.stringify(r));
    sprawdz(r.n > 0 && r.n14 > 0 && r.poziomy && r.blad === 0 && r.cien && r.szlak > 200 && !bledy.length, JSON.stringify([r, bledy]));
  },
  async 'dotknięcie szlaku i rzeki: karta, podświetlenie, odwrócenie, zapis w Śladach i na mapie'({page, url}) {
    await otworz(page, url);
    await wgrajTur(page);
    await kafle(page);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {},
        tx = () => (document.querySelector('.obk') || {textContent: ''}).textContent,
        kl = t => [...document.querySelectorAll('.obk button, .dback button')].filter(b => b.textContent.trim().startsWith(t)).pop().click(),
        d = await tuObj(165257),
        P = obLinie(d)[0],
        blisko = P.map(q => ({q, d: hav(q, [51.842, 19.472])})).sort((a, b) => a.d - b.d)[0].q;
      // żółty szlak – karta
      map.setView(blisko, 16, {animate: false});
      await obSzlak(165257);
      o.karta = tx();
      o.linie = OBK.g.getLayers().length;
      o.prof = !!document.querySelector('.obp svg path');
      const h1 = document.querySelector('.obt b').textContent;
      kl('Odwróć');
      await w(100);
      o.odwr = [h1, document.querySelector('.obt b').textContent];
      o.kier = OBK.g.getLayers()[0].getLatLngs()[0].slice(-1)[0];
      o.pocz = P[0];
      kl('Zapisz');
      await w(100);
      const n0 = TRK.items.length;
      [...document.querySelectorAll('.dback button')].find(b => /›/.test(b.textContent)).click();
      await w(200);
      const t = TRK.items[TRK.items.length - 1];
      o.zap = [TRK.items.length - n0, t.noTime, t.pts.length > 50, t.pts[5][2] > 100, !!OBK];
      // dotknięcie mapy: kilka szlaków w jednym miejscu albo jeden – zawsze karta; pusto – nic
      const R = await obSzukaj(L.latLng(blisko));
      o.pod = R.szlaki.includes(165257);
      o.tap = await obTap({latlng: L.latLng(blisko)});
      o.tapKarta = tx().length > 10;
      o.zamk = obClose() && !document.querySelector('.obk');
      // rzeka
      await obRzeka(1000006080097);
      o.rzeka = tx();
      const m0 = P0().length;
      function P0() {
        return window.eval('P').items;
      }
      kl('Zapisz na mapie');
      await w(50);
      o.naMapie = [P0().length - m0 > 0, P0()[P0().length - 1].t, P0()[P0().length - 1].nm];
      o.czas = [obCzas(3450, 611, 0, 'p') / 3600, obCzas(10000, 0, 0, 'p') / 3600].map(v => +v.toFixed(2));
      return o;
    });
    sprawdz(/Szlak pieszy żółty/.test(r.karta) && /km/.test(r.karta) && /ok\. .*pieszo/.test(r.karta) && r.linie >= 4 && r.prof, JSON.stringify(r));
    sprawdz(Math.abs(r.kier.lat - r.pocz[0]) < 1e-5 && r.zap.join() === '1,true,true,true,false', JSON.stringify(r));
    sprawdz(r.pod && r.tap && r.tapKarta && r.zamk && /Bzura-Łagiewniczanka.*ok\. [\d,]+ km/.test(r.rzeka) && r.naMapie.join() === 'true,line,Bzura-Łagiewniczanka', JSON.stringify(r));
    sprawdz(r.czas.join() === '2.47,2.5', 'czas przejścia: ' + r.czas);
  }
};
