// v164 (pkt 595): mapa offline – odczyt PMTiles, rysowanie czterech wyglądów, brak danych, okno pobierania, wydruk.
// Dane: wycinek prawdziwego pliku łódzkiego (Łagiewniki, zoom 6–14), © OpenStreetMap contributors (ODbL), © OpenMapTiles.
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {sprawdz} from '../srodowisko.mjs';

const PLIK = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../dane/mapa-probka.pmtiles'));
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
  async 'cztery wyglądy, dzień i noc: las i droga w swoich kolorach, bez filtra nocnego'({page, url}) {
    await otworz(page, url);
    await wgraj(page);
    for (const noc of [0, 1])
      for (const s of ['zwykla', 'turyst', 'spokoj', 'slonce']) {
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
      b[2].click();
      o.zap = localStorage.getItem('omm-off-styl');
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
      o.kopia = JSON.stringify(settingsObj()).includes('omm-mapy-off');
      return o;
    });
    sprawdz(r.styl === 'Zwykła,Turystyczna,Spokojna,W słońcu' && r.zap === 'spokoj', JSON.stringify(r));
    sprawdz(r.przed === 'Pobierz' && r.trwa === 'Przerwij' && r.w === '50%' && r.q.sha256[0] === 'b' && r.q.bytes === 113e6, JSON.stringify(r));
    sprawdz(r.po === 'Usuń' && r.meta === '2026-12-22' && /^Pobierz nowszą \(108 MB\)\|Usuń$/.test(r.now) && !r.kopia, JSON.stringify(r));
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
  }
};
