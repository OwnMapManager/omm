// v1.71: trasy pieszo i rowerem liczone w telefonie (pkt 626) i szukanie miejsc z pobranej mapy (pkt 625).
// Dane: wycinek z Łagiewnik (jak w 14 i 16) razem ze spisem miejsc dopisanym przez scripts/nazwy.py.
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {sprawdz} from '../srodowisko.mjs';

const D = n => fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../dane/' + n)).toString('base64'),
  czekaj = ms => new Promise(r => setTimeout(r, ms));
async function start(page, url) {
  await page.addInitScript(() => localStorage.setItem('omm-tut', 'karty'));
  await page.goto(url);
  await czekaj(2500);
  await page.evaluate(
    async ([a, b]) => {
      const F = {lodzkie: atob(a), 'lodzkie-tur': atob(b)};
      OM_P = {list: async () => ({maps: Object.keys(F).map(id => ({id, bytes: F[id].length}))}), read: async o => ({data: btoa(F[o.id].slice(o.offset, o.offset + o.length))})};
      // granica: cały pobrany obszar próbki (12 punktów, jak ze spisu)
      omMetaSet({lodzkie: {sha256: 'x', data: '2026-12-02', granica: [[18, 51], [19, 51], [20, 51], [21, 51], [21, 52], [21, 53], [20, 53], [19, 53], [18, 53], [18, 52.5], [18, 52], [18, 51.5]]}});
      omReset();
      localStorage.setItem('omm-off-styl', 'turyst');
      setBase('Mapa offline');
      map.setView([51.842, 19.472], 15, {animate: false});
      window.__br = [];
      brRoute = async p => (window.__br.push(p.length), {p: p.flatMap((q, i) => (i ? [[(q[0] + p[i - 1][0]) / 2 + 0.0004, (q[1] + p[i - 1][1]) / 2], q] : [q]))});
      window.__gt = async () => {
        for (let i = 0; i < 300 && (i < 2 || (GT && GT.busy)); i++) await new Promise(r => setTimeout(r, 20));
      };
      await new Promise(r => setTimeout(r, 600));
    },
    [D('mapa-probka.pmtiles'), D('tur-probka.pmtiles')]
  );
}
export const testy = {
  async 'silnik: spójna sieć, droga po ścieżkach przez kilka kafli, omijanie zajętej, rower, brak danych'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      const o = {},
        dl = p => p.reduce((s, q, i) => (i ? s + hav(p[i - 1], q) : 0), 0),
        A = [51.8395, 19.4655],
        B = [51.8465, 19.4795],
        [x, y] = siXY([51.842, 19.472]).map(Math.floor),
        K = await siKaf(x, y);
      // największa spójna część kafla
      const c = new Int32Array(K.n).fill(-1);
      let mx = 0;
      for (let i = 0; i < K.n; i++) {
        if (c[i] >= 0) continue;
        const st = [i];
        let n = 0;
        c[i] = i;
        while (st.length) {
          const u = st.pop();
          n++;
          for (let j = K.od[u]; j < K.od[u + 1]; j++) if (c[K.do[j]] < 0) ((c[K.do[j]] = i), st.push(K.do[j]));
        }
        mx = Math.max(mx, n);
      }
      o.siec = [K.n > 300, +(mx / K.n).toFixed(2), K.tel, K.nie];
      const q = await siTrasa(A, B);
      o.trasa = [Math.round(hav(A, B)), Math.round(dl(q.p)), q.kaf, hav(q.p[0], A) < 1, hav(q.p[q.p.length - 1], B) < 1, q.nie];
      // każdy odcinek (poza dojściami na końcach) leży na drodze z mapy: ta sama droga policzona od środka trasy
      const m = q.p[q.p.length >> 1],
        q2 = await siTrasa(m, B);
      o.srodek = Math.round(dl(q2.p) - dl(q.p.slice(q.p.length >> 1)));
      // zajęta droga → inna
      const T = {P: q.p, C: [0]};
      for (let i = 1; i < q.p.length; i++) T.C.push(T.C[i - 1] + hav(q.p[i - 1], q.p[i]));
      T.len = T.C[T.C.length - 1];
      const om = [];
      for (let s = 80; s < T.len - 80; s += 20) om.push(gtAt(T, s));
      const z = await siTrasa(A, B, {om});
      o.omija = [Math.round(gtPowtorki(q.p, [T]).m), Math.round(gtPowtorki(z.p, [T]).m)];
      o.rower = Math.round(dl((await siTrasa(A, B, {r: 1})).p));
      o.poza = await siTrasa([50.1, 18.2], [50.11, 18.21]).catch(() => 'błąd');
      o.stop = await siTrasa(A, B, {zyje: () => false}).then(v => v === null || !!v.p);
      return o;
    });
    sprawdz(r.siec[0] && r.siec[1] > 0.85 && r.siec[2] && !r.siec[3], JSON.stringify(r));
    sprawdz(r.trasa[1] >= r.trasa[0] && r.trasa[1] < r.trasa[0] * 1.8 && r.trasa[2] >= 2 && r.trasa[3] && r.trasa[4] && !r.trasa[5] && Math.abs(r.srodek) < 60, JSON.stringify(r));
    sprawdz(r.omija[1] < r.omija[0] * 0.5 && r.rower > r.trasa[0] && r.poza === null && r.stop, JSON.stringify(r));
  },
  async 'wycieczka: bez serwera na pobranej mapie, powtórki łączone, karta z animacją, ✕ przerywa'({page, url}) {
    const bledy = [];
    page.on('pageerror', e => bledy.push(e.message));
    await start(page, url);
    const r = await page.evaluate(async () => {
      const o = {},
        w = ms => new Promise(r => setTimeout(r, ms)),
        P0 = [[51.8395, 19.4655, 'Kaloryfer'], [51.8396, 19.4656, 'kaloryfer'], [51.8465, 19.4705, 'Wiata'], [51.8445, 19.4795, 'Źródło']];
      await gtStart();
      const zaz = () => P0.forEach(q => gtPrzelacz({k: 'p', ll: [q[0], q[1]], nm: q[2]}, () => false));
      zaz();
      gtDoUkladu();
      GT.start = {t: 'z', z: GT.Z[0].z};
      const l = gtUlozT();
      const c = document.querySelector('.gtk');
      o.karta = [!!c.querySelector('.gtukl .gtkr svg'), !!c.querySelector('.gtpas i'), /Układam trasę….*Szukam ścieżek między 4 punktami/s.test(c.innerText), c.offsetHeight < 130];
      await l;
      await __gt();
      o.E = GT.E.map(e => e.nm).join();
      o.br = __br.length;
      o.ok = [GT.seg.every(q => q.ok === 1 && q.tel === 1), /km\s·\sok\./.test(c.textContent), !c.querySelector('.gtukl'), document.querySelectorAll('.gtleci').length];
      // ✕ przy pierwszym układaniu – zaznaczenie zostaje
      gtDalej();
      gtDoUkladu();
      const st = siTrasa;
      siTrasa = async (...a) => (await w(300), st(...a));
      GT_LEG.clear();
      const l2 = gtUlozT();
      await w(150);
      o.leci = document.querySelectorAll('.gtleci').length;
      [...document.querySelectorAll('.gtk button')].find(b => b.getAttribute('aria-label') === _t('Przerwij') || b.title === _t('Przerwij')).click();
      await l2;
      await w(700);
      o.stop = [GT.faza, GT.busy, GT.Z.length, /Zaznaczone:\s3/.test(document.querySelector('.gtk').textContent)];
      siTrasa = st;
      // poza mapą: jedno zapytanie o wszystkie odcinki
      gtKoniec();
      localStorage.removeItem(GT_KEY);
      GT_LEG.clear();
      __br.length = 0;
      await gtStart();
      const d = 1.2;
      [[50.77, 15.75, 'A'], [50.78, 15.76, 'B'], [50.775, 15.78, 'C'], [50.765, 15.77, 'D']].forEach(q => gtPrzelacz({k: 'p', ll: [q[0], q[1]], nm: q[2]}, () => false));
      gtDoUkladu();
      GT.start = {t: 'z', z: GT.Z[0].z};
      await gtUlozT();
      await __gt();
      o.serwer = [__br.join(), GT.seg.length, GT.seg.every(q => q.ok === 1 && hav(q.p[0], q.a) < 1 && hav(q.p[q.p.length - 1], q.b) < 1 && q.len < 3000)];
      return o;
    });
    sprawdz(r.karta.join() === 'true,true,true,true' && r.E === 'Kaloryfer,Wiata,Źródło' && r.br === 0 && r.ok.join() === 'true,true,true,0', JSON.stringify([r, bledy]));
    sprawdz(r.leci > 0 && r.stop.join() === 'zaz,false,3,true' && !bledy.length, JSON.stringify([r, bledy]));
    sprawdz(r.serwer.join('|') === '5|4|true', JSON.stringify(r));
  },
  async 'Szukaj: miejsca z pobranej mapy od razu, wszystkie na mapie, „Szukaj w tej okolicy”, odmowa serwera'({page, url}) {
    const bledy = [];
    page.on('pageerror', e => bledy.push(e.message));
    await start(page, url);
    const r = await page.evaluate(async () => {
      const o = {},
        w = ms => new Promise(r => setTimeout(r, ms)),
        S = (await miSpis())[0],
        pisz = async t => {
          document.querySelectorAll('.dback').forEach(e => e.remove());
          searchDlg();
          const i = document.querySelector('.srchdlg input');
          i.value = t;
          i.dispatchEvent(new Event('input', {bubbles: true}));
          await w(60);
        },
        wid = e => getComputedStyle(e).display !== 'none';
      const poi = S.N.map((n, i) => ({n, i, k: S.k[S.r[i]]})).find(q => q.k.l === 'poi' && q.n.length > 6);
      o.ile = S.n;
      await pisz('');
      const bt = [...document.querySelectorAll('.srchdlg .ombrow button')];
      o.guziki = [bt.length, new Set(bt.map(b => Math.round(b.getBoundingClientRect().top))).size, bt.every(b => b.scrollWidth <= b.clientWidth + 1)];
      await pisz(poi.n);
      o.nazwa = document.querySelector('.srchdlg .trow b').textContent === poi.n;
      o.schowane = !wid(document.querySelector('.srchdlg .ombrow'));
      await pisz('przystanek autob');
      o.brak = /Szukaj adresu/.test(document.querySelector('.srchdlg .abody').textContent);
      await pisz('wiaty');
      const R = [...document.querySelectorAll('.srchdlg .trow')].map(e => e.textContent);
      o.wiaty = [R.length > 1, R.filter(t => /Wiata/.test(t)).length > 1, /od najbliższego/.test(document.querySelector('.srchdlg .abody').textContent)];
      document.querySelector('.srchall').click();
      await w(400);
      const k = document.querySelector('.wynk');
      o.mapa = [document.querySelectorAll('.wynp').length > 1, !k.hidden, /Wiaty i schrony.*w tym widoku/s.test(k.innerText), document.querySelector('.wynb').hidden, !document.querySelector('.dback')];
      const d = [...document.querySelectorAll('.wynl b')].map(b => b.parentNode.textContent.match(/([\d,]+) (m|km) od/)).map(m => parseFloat(m[1].replace(',', '.')) * (m[2] === 'km' ? 1000 : 1));
      o.kolej = d.every((v, i) => !i || v >= d[i - 1]);
      map.panBy([200, 0], {animate: false});
      await w(200);
      o.przycisk = !document.querySelector('.wynb').hidden;
      document.querySelector('.wynb button').click();
      await w(400);
      o.po = [document.querySelector('.wynb').hidden, WYN.L.every(q => map.getBounds().pad(0.01).contains(q.c))];
      // karta miejsca zasłania listę, po zamknięciu lista wraca
      map.setView(WYN.L.length ? WYN.L[0].c : [51.842, 19.472], 15, {animate: false});
      await wynTutaj();
      document.querySelector('.wynl button').click();
      await w(700);
      o.karta = [!!OBK && /Wiata/.test(OBK.el.innerText) && /Nawiguj/.test(OBK.el.innerText), k.hidden];
      obClose();
      o.wraca = [!k.hidden, document.body.classList.contains('obon')];
      k.querySelector('.shx').click();
      o.koniec = [WYN === null, document.querySelectorAll('.wynk, .wynb, .wynp').length, document.body.classList.contains('obon')];
      // odmowa serwera adresów to nie „nic nie znaleziono”
      const f = window.fetch;
      window.fetch = async u => (/nominatim/.test(String(u)) ? new Response('Access blocked', {status: 403}) : f(u));
      await pisz('ulica zmyślona 5');
      [...document.querySelectorAll('.srchdlg .trow')].find(e => /Szukaj adresu/.test(e.textContent)).click();
      await w(300);
      o.odmowa = document.querySelector('.srchdlg .abody').textContent;
      window.fetch = f;
      return o;
    });
    sprawdz(r.ile > 100 && r.guziki.join() === '4,2,true' && r.nazwa && r.schowane && r.brak, JSON.stringify(r));
    sprawdz(r.wiaty.join() === 'true,true,true' && r.mapa.join() === 'true,true,true,true,true' && r.kolej && r.przycisk && r.po.join() === 'true,true', JSON.stringify(r));
    sprawdz(r.karta.join() === 'true,true' && r.wraca.join() === 'true,true' && r.koniec.join() === 'true,0,false' && !bledy.length, JSON.stringify([r, bledy]));
    sprawdz(/odmówił odpowiedzi \(kod 403\)/.test(r.odmowa) && !/nic nie znaleziono/.test(r.odmowa), r.odmowa);
  }
};
