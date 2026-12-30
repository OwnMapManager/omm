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
  // v1.75: cała Polska – lista w aplikacji taka sama jak w budowaniu map; najpierw miejsce, w którym jesteś, potem pobrane
  async '16 województw: zgodność z budowaniem map, kolejność na liście, wąski ekran, pomoc'({page, url}) {
    const yml = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../.github/workflows/mapa-offline.yml'), 'utf8'),
      listy = [...yml.matchAll(/woj: \[([^\]]+)\]/g)].map(m => m[1].split(',').map(x => x.trim()).sort().join());
    await page.setViewportSize({width: 360, height: 740});
    await otworz(page, url);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {ids: Object.keys(OM_N).sort().join()},
        kw = (a, b) => [[a, b], [a + 1, b], [a + 1, b + 1], [a, b + 1], [a, b]];
      omSpis = async () => Object.keys(OM_N).map((id, i) => ({id, bajty: 1e8 + i * 1e6, sha256: 'b'.repeat(64), data: '2026-12-30', granica: id === 'podlaskie' ? kw(22.5, 53) : kw(1, 1 + i), tur: {bajty: 1e7, sha256: 'd'.repeat(64)}}));
      OM_P = {list: async () => ({maps: [{id: 'slaskie', bytes: 1e8}, {id: 'slaskie-tur', bytes: 1e7}]}), addListener: async () => ({remove() {}})};
      map.setView([53.4, 23], 12, {animate: false});
      omDlg();
      await w(150);
      const naz = () => [...document.querySelectorAll('.omreg b')].map(b => b.textContent);
      o.n = naz().filter(t => t !== 'Cała Polska');
      o.szer = [...document.querySelectorAll('.omreg')].every(e => e.scrollWidth <= e.clientWidth + 1);
      o.wys = document.querySelector('.omreg.omk').offsetHeight;
      me = L.marker([53.4, 23]);
      OM_DRAW();
      await w(80);
      o.gps = naz()[1];
      me = null;
      o.pom = [HELP_PL, HELP_EN].map(H => H.flatMap(t => t[2]).filter(q => /7 razy|7 times/.test(q[1])).length).join();
      return o;
    });
    sprawdz(listy.length === 2 && listy.every(l => l === r.ids) && r.ids.split(',').length === 16, JSON.stringify({listy, ids: r.ids}));
    sprawdz(r.n.length === 16 && r.n[0] === 'Podlaskie · na środku mapy' && r.n[1] === 'Śląskie' && r.n[2] === 'Dolnośląskie' && r.n[6] === 'Łódzkie' && r.n[15] === 'Zachodniopomorskie', JSON.stringify(r.n));
    sprawdz(r.gps === 'Podlaskie · tu jesteś' && r.szer && r.wys <= 84 && r.pom === '1,1', JSON.stringify(r));
  },
  // v1.76 (pkt 650): kolejka i „Pobierz całą Polskę”
  async 'kolejka map: cała Polska, wyjęcie, przerwanie jednej i wszystkich, ponowienie po zerwaniu, brak miejsca'({page, url}) {
    await page.setViewportSize({width: 360, height: 740});
    await otworz(page, url);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {},
        X = ['opolskie', 'lubuskie', 'podlaskie', 'pomorskie'],
        J = {},
        q = [],
        prz = t => [...document.querySelectorAll('.omd button')].find(b => b.textContent.trim().startsWith(t)),
        tak = async t => ((await w(60)), [...document.querySelectorAll('.dback .db button')].filter(b => b.textContent.trim() === t).pop().click(), await w(80)),
        karta = id => [...document.querySelectorAll('.omreg')].find(e => e.querySelector('b').textContent.startsWith(OM_N[id]));
      let ok = null,
        nie = null,
        em = null,
        free = 9e9;
      OM_PAUZA = 0;
      omSpis = async () => X.map(id => ({id, bajty: 5e8, sha256: 'b'.repeat(64), data: '2026-12-30'}));
      OM_P = {
        list: async () => ({maps: Object.keys(J).map(id => ({id, bytes: 5e8})), free}),
        addListener: async (n, f) => ((em = f), {remove() {}}),
        download: d => (q.push(d.id), new Promise((a, b) => ((ok = () => ((J[d.id] = 1), a({}))), (nie = b)))),
        cancel: async () => nie(Object.assign(new Error('Przerwano pobieranie.'), {code: 'PRZERWANO'})),
        remove: async () => {}
      };
      omDlg();
      await w(150);
      o.napis = document.querySelector('.omall button').textContent.trim();
      // za mało miejsca – nic nie rusza
      free = 1e9;
      document.querySelector('.omall button').click();
      await tak('Pobierz');
      o.malo = [...document.querySelectorAll('.dback')].pop().textContent.includes('Za mało miejsca') && !q.length && !OM_BIEG;
      [...document.querySelectorAll('.dback')].pop().querySelector('.db button').click();
      await w(80);
      free = 9e9;
      document.querySelector('.omall button').click();
      await tak('Pobierz');
      em({id: q[0], done: 25e7, total: 5e8, check: false});
      await w(20);
      o.razem = document.querySelector('.omrn').textContent + '|' + document.querySelector('.omall .ompr i').style.width + '|' + document.querySelector('.omreg:not(.omall) .ompr i').style.width;
      o.czeka = [...document.querySelectorAll('.omreg small')].filter(e => /^Czeka w kolejce/.test(e.textContent)).length;
      o.szer = [...document.querySelectorAll('.omreg')].every(e => e.scrollWidth <= e.clientWidth + 1);
      // zerwane połączenie: ta sama mapa jeszcze raz
      nie(new Error('Połączenie zerwane – pobieranie można wznowić.'));
      await w(120);
      o.pon = q.join();
      ok();
      await w(120);
      // „Wyjmij” z kolejki ostatniej, „Przerwij” bieżącej – rusza następna
      const ost = OM_KO[OM_KO.length - 1].id;
      karta(ost).querySelector('button').click();
      await w(80);
      o.ile = OM_RAZ.ile + '/' + OM_KO.length;
      const bie = OM_DL.id;
      karta(bie).querySelector('button').click();
      await w(120);
      o.nast = OM_DL && OM_DL.id !== bie && OM_DL.id !== ost && OM_RAZ.ile === 2;
      // ponowne „Pobierz” dokłada do kolejki, „Przerwij wszystko” kończy
      karta(ost).querySelector('button').click();
      await w(100);
      o.dolozone = OM_KO.map(m => m.id).join() === ost;
      prz('Przerwij wszystko').click();
      await w(150);
      o.kon = !OM_BIEG && !OM_RAZ && !OM_DL && !OM_KO.length && Object.keys(J).length === 1 && Object.keys(omMeta()).length === 1;
      o.reszta = document.querySelector('.omall button').textContent.trim();
      o.q = q.length;
      return o;
    });
    sprawdz(r.napis === 'Pobierz całą Polskę (1,9 GB)' && r.malo, JSON.stringify(r));
    sprawdz(r.razem === 'Pobieram 1 z 4 · Lubuskie|12.5%|50%' && r.czeka === 3 && r.szer && r.pon === 'lubuskie,lubuskie', JSON.stringify(r));
    sprawdz(r.ile === '3/1' && r.nast && r.dolozone && r.kon && /^Pobierz resztę Polski \(1,4 GB\)$/.test(r.reszta) && r.q === 4, JSON.stringify(r));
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
            for (let i = 0; i < d.length; i += 4) if (d[i] < 85 && d[i + 1] > 85 && d[i + 1] < 132 && d[i + 2] > 170) s.add(i); // niebieski szlak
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
      [...document.querySelectorAll('.dback button')].find(b => /ślady|›/.test(b.textContent)).click();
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
  },
  // v1.69 (pkt 621): obszar pocięty na kafle wraca w jednym kawałku, z dziurą i dokładną powierzchnią
  async 'obszar z wielu kafli: obrys, dziura, powierzchnia, brak sąsiedniego kafla'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(async () => {
      // kształt w jednostkach wspólnych dla 3×3 kafli: litera L z dziurą na styku kafli
      const X0 = 9000,
        Y0 = 5400,
        U = [[1000, 1000], [9000, 1500], [9100, 5000], [5000, 5200], [5200, 11000], [900, 10800], [1000, 1000]],
        D = [[3000, 3000], [3000, 5000], [5000, 4900], [4800, 3100], [3000, 3000]],
        kaf = (tx, ty) => {
          // cięcie z zapasem 64 jednostek, jak w prawdziwych kaflach, i zaokrąglenie
          const b = [tx * 4096 - 64, ty * 4096 - 64, tx * 4096 + 4160, ty * 4096 + 4160],
            tnij = R => {
              for (const [o, v, s] of [[0, b[0], 1], [0, b[2], -1], [1, b[1], 1], [1, b[3], -1]]) {
                const N = [];
                for (let i = 0; i < R.length; i++) {
                  const p = R[(i + R.length - 1) % R.length],
                    q = R[i],
                    a = (p[o] - v) * s >= 0,
                    c = (q[o] - v) * s >= 0,
                    t = (v - p[o]) / (q[o] - p[o]);
                  if (a !== c) N.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
                  if (c) N.push(q);
                }
                R = N;
                if (!R.length) return null;
              }
              R = R.map(q => [Math.round(q[0] - tx * 4096), Math.round(q[1] - ty * 4096)]);
              return [...R, R[0]];
            },
            g = [tnij(U.slice(1)), tnij(D.slice(1))].filter(Boolean);
          if (!g[0]) return {landcover: []};
          const x = g[0].map(q => q[0]),
            y = g[0].map(q => q[1]);
          return {landcover: [{t: 3, p: {class: 'wood'}, g, b: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]}]};
        },
        ll = q => omLL(14, X0, Y0, q),
        wzor = area(U.slice(1).map(ll)) - area(D.slice(1).map(ll)),
        o = {};
      let brak = '';
      omData = async (z, x, y) => (x - X0 + ',' + (y - Y0) === brak ? null : kaf(x - X0, y - Y0));
      for (const [k, q] of [['a', [2000, 2000]], ['b', [6000, 4500]], ['c', [2000, 9000]]]) {
        const tx = Math.floor(q[0] / 4096),
          ty = Math.floor(q[1] / 4096),
          R = await obObszar('landcover', kaf(tx, ty).landcover[0], 14, X0 + tx, Y0 + ty, [q[0] - tx * 4096, q[1] - ty * 4096], () => true);
        o[k] = [+(R.m2 / wzor).toFixed(3), R.dziury.length, R.luka, R.kaf.size > 4];
        o.pole = +(area(obPole(R)) / R.pelne).toFixed(3);
      }
      brak = '0,2';
      const R = await obObszar('landcover', kaf(0, 0).landcover[0], 14, X0, Y0, [2000, 2000], () => true);
      o.brak = [R.luka, R.m2 < wzor * 0.97 && R.m2 > wzor * 0.5, +(R.m2 / wzor).toFixed(2)];
      o.duzy = await obObszar('landcover', kaf(0, 0).landcover[0], 14, X0, Y0, [2000, 2000], () => true, 3);
      return o;
    });
    sprawdz([r.a, r.b, r.c].every(q => q.join() === '1,1,false,true') && r.pole === 1, JSON.stringify(r));
    sprawdz(r.brak.slice(0, 2).join() === 'true,true' && r.duzy === null, JSON.stringify(r));
  },
  async 'dotknięcie miejsca, jeziora, drogi i lasu: karty, godziny i telefon, zapis pola, druga karta zamyka'({page, url}) {
    const bledy = [];
    page.on('pageerror', e => bledy.push(e.message));
    await otworz(page, url);
    await wgrajTur(page);
    await kafle(page);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {},
        n = 2 ** 14,
        x = Math.floor(((19.472 + 180) / 360) * n),
        y = Math.floor(((1 - Math.asinh(Math.tan((51.842 * Math.PI) / 180)) / Math.PI) / 2) * n),
        T = await omData(14, x, y),
        tx = () => (document.querySelector('.obk') || {textContent: ''}).textContent,
        tap = async ll => {
          const e = {latlng: L.latLng(ll)};
          return (await obTap(e)) || (await obTlo(e));
        },
        it = () => window.eval('P').items;
      map.setView([51.842, 19.472], 16, {animate: false});
      await w(1200);
      // ikona: pałac
      const pal = T.poi.find(f => f.p.class === 'castle'),
        pl = omLL(14, x, y, pal.g[0][0]);
      map.setView(pl, 16, {animate: false});
      await w(1200);
      const K = await tuKaf(12, x >> 2, y >> 2);
      K.p.push([((x / 4) % 1) * 8192 + pal.g[0][0][0] / 2, ((y / 4) % 1) * 8192 + pal.g[0][0][1] / 2, {t: 'castle', n: pal.p.name, h: 'Mo-Fr 08:00-16:00', f: '+48 42 111 22 33', w: 'https://www.przyklad.pl/', c: 12}]);
      o.t1 = await tap(pl);
      o.palac = tx();
      o.przyc = [...document.querySelectorAll('.obk .obb button')].map(b => b.textContent.trim()).join('|');
      // przy otwartej karcie dotknięcie drogi tylko zamyka
      const las = T.landcover.find(f => f.p.class === 'wood' && f.g[0].length > 6);
      o.zamyka = [await tap(omLL(14, x, y, las.g[0][0])), !!document.querySelector('.obk') && tx() === o.palac];
      obClose();
      // jezioro
      const wn = T.water_name.find(f => f.t === 1 && T.water.some(g => obW(f.g[0][0], g.g))),
        e = {latlng: L.latLng(omLL(14, x, y, wn.g[0][0]))};
      map.setView(e.latlng, 16, {animate: false});
      o.t2 = await obTlo(e);
      o.jez = [omNm(wn.p), tx()];
      const n0 = it().length;
      [...document.querySelectorAll('.obk button')].find(b => b.textContent.trim() === 'Zapisz jako pole').click();
      const p = it()[it().length - 1];
      o.pole = [it().length - n0, p.t, p.nm === omNm(wn.p), p.p.length > 8, area(p.p) > 5000];
      // droga z nazwą
      const dr = T.transportation_name.find(f => f.p.name === 'Okólna'),
        q = dr.g[0][Math.floor(dr.g[0].length / 2)],
        ed = {latlng: L.latLng(omLL(14, x, y, q))};
      map.setView(ed.latlng, 16, {animate: false});
      o.t3 = await obTlo(ed);
      o.droga = tx();
      obClose();
      o.zak = [obZakazy({class: 'path', foot: 'no', bicycle: 'no'}).length, obZakazy({class: 'minor', access: 'no', bicycle: 'yes'})[0], obZakazy({class: 'minor'}).length, obZakazy({class: 'motorway'})[0]];
      o.park = [{class: 'nature_reserve', name: 'Rezerwat Kopce'}, {class: 'nature_reserve', name: 'Żabie Doły'}, {class: 'protected_area', name: 'Park Krajobrazowy X'}].map(obParkTxt).join('|');
      return o;
    });
    sprawdz(r.t1 && /Zamek lub pałac/.test(r.palac) && /08:00-16:00/.test(r.palac) && /42 111 22 33/.test(r.palac) && /przyklad\.pl/.test(r.palac) && /Liczba miejsc: 12/.test(r.palac), JSON.stringify(r));
    sprawdz(r.przyc === 'Zapisz|Nawiguj|Zaplanuj wycieczkę' && r.zamyka[1] === false, JSON.stringify(r));
    sprawdz(r.t2 && r.jez[1].startsWith(r.jez[0]) && /Jezioro lub zbiornik|Staw/.test(r.jez[1]) && r.pole.join() === '1,poly,true,true,true', JSON.stringify(r));
    sprawdz(r.t3 && /^Okólna/.test(r.droga) && /Droga|Ulica/.test(r.droga), JSON.stringify(r));
    sprawdz(r.zak.join('|') === '2|Bez wstępu albo droga prywatna – rowerem wolno|0|Zakaz dla pieszych i rowerów' && r.park === 'Rezerwat przyrody|Obszar chroniony|Park krajobrazowy' && !bledy.length, JSON.stringify([r, bledy]));
  },
  async 'profil w stopach: równa podziałka i zero bez przecinka; drzewka tylko w lesie i od zbliżenia 13'({page, url}) {
    await otworz(page, url, () => localStorage.setItem('omm-units', 'imp'));
    const r = await page.evaluate(() => {
      const e = Array.from({length: 40}, (_, i) => 500 + i * 10),
        t = () => [...obProfil(e, 5000, '#000').querySelectorAll('text:not([font-weight])')].map(q => q.textContent),
        o = {os: t()};
      const lic = (z, kl) => {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const x = c.getContext('2d'),
          f = {t: 3, p: {class: kl}, g: [[[0, 0], [2048, 0], [2048, 4096], [0, 4096], [0, 0]]], b: [0, 0, 2048, 4096]},
          T = {landcover: [f], _lb: new Map()};
        omPaint(x, T, {x: 9000, y: 5400, z}, z, 9000, 5400, 1, 'turyst', 0, null);
        const d = x.getImageData(0, 0, 256, 256).data,
          k = [1, 3, 5].map(i => parseInt(OM_K.turyst[0].drz.slice(i, i + 2), 16)),
          n = [0, 0];
        for (let i = 0; i < d.length; i += 4) if (d[i] === k[0] && d[i + 1] === k[1] && d[i + 2] === k[2]) n[(i / 4) % 256 < 134 ? 0 : 1]++;
        return n;
      };
      o.las = lic(14, 'wood');
      o.trawa = lic(14, 'grass');
      o.daleko = lic(12, 'wood');
      return o;
    });
    sprawdz(+r.os[0] >= 1500 && r.os.slice(0, 2).every(v => +v % 100 === 0) && r.os.includes('0 mi'), JSON.stringify(r));
    sprawdz(r.las[0] > 200 && r.las[1] === 0 && !r.trawa[0] && !r.daleko[0], JSON.stringify(r));
  }
};
