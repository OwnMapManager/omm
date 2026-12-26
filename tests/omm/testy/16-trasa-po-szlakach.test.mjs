// v1.68 (pkt 619): trasa po szlakach – układ (wejście i zejście ze szlaku), poprawki palcem, cofanie, szkic, zapis.
// Dane: wycinek „tur” z Łagiewnik (jak w 14); serwer tras udawany (odcinek prosty z jednym punktem pośrednim).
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
      omReset();
      map.setView([51.842, 19.472], 15, {animate: false});
      window.__br = 0;
      brRoute = async p => (window.__br++, {p: [p[0], [(p[0][0] + p[1][0]) / 2 + 0.0003, (p[0][1] + p[1][1]) / 2], p[1]]});
      window.__gt = async () => {
        for (let i = 0; i < 200 && (i < 2 || GT.busy); i++) await new Promise(r => setTimeout(r, 20));
      };
      await gtStart();
    },
    [D('mapa-probka.pmtiles'), D('tur-probka.pmtiles')]
  );
}
export const testy = {
  async 'układ: szlak tylko między sąsiednimi punktami, dojścia i powrót, uchwyty, etapy'({page, url}) {
    const bledy = [];
    page.on('pageerror', e => bledy.push(e.message));
    await start(page, url);
    const r = await page.evaluate(async () => {
      const o = {mode, sty: omSty(), baza: curKey, pas: document.querySelector('.gtbar').textContent, karta: document.querySelector('.gtk').hidden},
        T = await gtTrail(165257),
        t0 = gtNear(T, [51.842, 19.472]).s,
        A = gtAt(T, t0 - 800),
        B = gtAt(T, t0 + 900),
        S = [A[0] + 0.002, A[1]],
        s = () => GT.seg.map(q => q.w || 's').join();
      GT.faza = 'trasa';
      GT.E.push({k: 'p', ll: S, nm: 'Start', kr: 'start'});
      gtDodaj({k: 's', id: 165257, tap: gtAt(T, t0)});
      await __gt();
      gtDodaj({k: 'p', ll: B, nm: 'Meta'});
      await __gt();
      const e = GT.E[1];
      o.seg = s();
      o.obejmuje = Math.min(e.A, e.B) <= t0 + 1 && Math.max(e.A, e.B) >= t0 - 1;
      o.wej = [Math.round(hav(gtAt(T, e.B), B)), Math.round(hav(gtAt(T, e.A), S) - gtNear(T, S).d)];
      o.br = __br;
      o.pasek = document.querySelector('.gtbar').hidden;
      o.uch = document.querySelectorAll('.gth').length;
      GT.et = true; // v1.72: lista etapów rozwijana osobno
      gtKarta();
      o.karta1 = document.querySelector('.gtk').innerText.replace(/\s+/g, ' ');
      o.prof = !!document.querySelector('.gtk .obp') && GT.prof.e.length > 20;
      // bez powrotu
      gtHist();
      GT.back = false;
      gtLicz();
      await __gt();
      o.bez = s();
      gtCofnij();
      await __gt();
      o.cof = s() + GT.back;
      // własna poprawka zostaje po dodaniu kolejnego punktu
      e.a = null;
      gtHist();
      GT.E[1].b = GT.E[1].A + (GT.E[1].B - GT.E[1].A) / 2;
      const b = GT.E[1].b;
      gtLicz();
      await __gt();
      GT.E.push({k: 'p', ll: [B[0] + 0.003, B[1]], nm: 'Dalej'});
      gtLicz();
      await __gt();
      o.popr = [Math.abs(GT.E[1].B - b) < 0.1, /poprawiony/.test(document.querySelector('.gtk').textContent), document.querySelectorAll('.gth.on').length];
      const P = gtPath();
      o.ciagla = P.every((p, i) => !i || hav(p, P[i - 1]) < 1500) && hav(P[0], P[P.length - 1]) < 5;
      return o;
    });
    sprawdz(r.mode === 'gt' && r.baza === 'Mapa offline' && r.sty === 'turyst' && /Dotykaj w dowolnej kolejności/.test(r.pas) && !r.karta, JSON.stringify(r));
    sprawdz(/^dojscie,s,(przejscie,)?powrot$/.test(r.seg) && r.obejmuje && r.wej[0] < 60 && r.wej[1] < 60 && r.br >= 2 && r.pasek, JSON.stringify(r));
    sprawdz(r.uch >= 1 && /km · ok\. .*powrót do startu.*Start start.*żółty.*Meta.*powrót dobrany przez OMM.*Zapisz Nawiguj Zaznaczam dalej/.test(r.karta1) && r.prof, JSON.stringify(r));
    sprawdz(!/powrot/.test(r.bez) && r.cof === r.seg + 'true' && r.popr.join() === 'true,true,1' && r.ciagla && !bledy.length, JSON.stringify([r, bledy]));
  },
  async 'upuszczanie: przerywana na szlaku i obok, kolor na inny szlak; szkic, brak sieci, zapis'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {},
        T = await gtTrail(165257),
        t0 = gtNear(T, [51.842, 19.472]).s,
        X = await tuDane(14, Math.floor(((19.472 + 180) / 360) * 16384), Math.floor(((1 - Math.asinh(Math.tan((51.842 * Math.PI) / 180)) / Math.PI) / 2) * 16384)),
        inny = X.t.flatMap(t => t.i).find(i => i !== 165257 && X.o[i][0] === 'p'),
        T2 = await gtTrail(inny),
        // miejsce, gdzie drugi szlak biegnie sam
        q2 = T2.P.map((p, i) => ({p, d: gtNear(T, p).d, h: hav(p, [51.842, 19.472])})).filter(q => q.d > 150 && q.h < 1500).sort((a, b) => a.h - b.h)[0].p;
      GT.faza = 'trasa';
      GT.E = [{k: 'p', ll: [51.846, 19.476], nm: 'A'}, {k: 's', id: 165257, tap: gtAt(T, t0)}, {k: 'p', ll: gtAt(T, t0 + 700), nm: 'B'}];
      gtLicz();
      await __gt();
      // dojście upuszczone na tym samym szlaku – tam wejście
      await gtUpusc(GT.seg[0], L.latLng(gtAt(T, t0 + 200)));
      await __gt();
      o.wej = Math.abs(GT.E[1].a - (t0 + 200)) < 30;
      // powrót upuszczony w szczerym polu – punkt kształtujący
      const pow = GT.seg.find(q => q.w === 'powrot');
      const osz = obSzukaj;
      obSzukaj = async () => ({szlaki: [], o: {}});
      await gtUpusc(pow, L.latLng(51.85, 19.49));
      obSzukaj = osz;
      await __gt();
      o.pkt = GT.E[3] && GT.E[3].sh === 1;
      // kolorowy odcinek na inny szlak
      const dlg0 = document.querySelectorAll('.dback').length,
        p = gtUpusc(GT.seg.find(q => q.t === 's'), L.latLng(q2));
      await w(300);
      if (document.querySelectorAll('.dback').length > dlg0) document.querySelector('.dback .db button').click();
      await p;
      await __gt();
      o.inny = GT.E[1].k === 's' && GT.E[1].id !== 165257 && GT.E[1].a === undefined;
      o.szkic = JSON.parse(localStorage.getItem(GT_KEY)).E.length;
      o.bezT = !/"T"/.test(localStorage.getItem(GT_KEY));
      // brak serwera – prosto, z informacją
      brRoute = async () => {
        throw new Error('test');
      };
      routeSeg = async (a, b) => ({p: [a, b], bad: 'net'});
      GT_LEG.clear();
      gtLicz();
      await __gt();
      o.siec = /Spróbuj ponownie/.test(document.querySelector('.gtk').textContent);
      // zapis
      const n = TRK.items.length,
        GT_E = GT.E.length;
      gtZapisz();
      await w(200);
      [...document.querySelectorAll('.dback button')].find(b => /ślady|›/.test(b.textContent)).click();
      await w(300);
      [...document.querySelectorAll('.dback button')].find(b => /^(OK|Zapisz|Gotowe)/.test(b.textContent.trim())).click();
      await w(300);
      const t = TRK.items[TRK.items.length - 1];
      o.zap = [TRK.items.length - n, t.noTime, t.pts.length > 5, t.pts[3][2] > 100, !t.ds && t.wyc.E.length === GT_E && t.wyc.len > 500, /^A – B/.test(t.nm)];
      o.po = [mode, !!GT, document.querySelectorAll('.gtk, .gtbar').length, localStorage.getItem(GT_KEY), $('info').style.display];
      return o;
    });
    sprawdz(r.wej && r.pkt && r.inny && r.szkic === 4 && r.bezT && r.siec, JSON.stringify(r));
    sprawdz(r.zap.join() === '1,true,true,true,true,true' && r.po.join() === ',false,0,,none', JSON.stringify(r));
  },
  // v1.70 (pkt 622, 624): zaznaczanie jak leci, jedno „Ułóż”, kolejność dobiera OMM
  async 'wycieczka: zaznaczanie, odznaczanie, cofanie, punkt pośredni, własne obiekty, start i meta, rower'({page, url}) {
    const bledy = [];
    page.on('pageerror', e => bledy.push(e.message));
    await start(page, url);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {},
        T = await gtTrail(165257),
        t0 = gtNear(T, [51.842, 19.472]).s,
        tap = async ll => {
          await gtTap({latlng: L.latLng(ll)});
          await w(60);
        },
        kl = t => [...document.querySelectorAll('.gtk button')].find(b => b.textContent.trim().startsWith(t)).click(),
        tx = () => document.querySelector('.gtk').innerText.replace(/\s+/g, ' ');
      await w(1200);
      o.pusto = [tx(), [...document.querySelectorAll('.gtk button')].find(b => /Ułóż/.test(b.textContent)).disabled];
      await tap(gtAt(T, t0));
      o.s1 = GT.Z.map(e => e.k + (e.ids || []).includes(165257)).join();
      await tap(gtAt(T, t0 + 60));
      o.odzn = GT.Z.length; // ten sam szlak = odznaczenie
      gtCofnij();
      o.cof = GT.Z.length;
      // własne obiekty
      const l = allL()[0].l.id,
        A = gtAt(T, t0 - 900);
      P.items.push({id: 'pp', t: 'pin', p: [[A[0] + 0.001, A[1]]], i: '📍', c: '#d00', l, nm: 'Moja wiata', up: 1}, {id: 'pl', t: 'line', p: [[51.845, 19.47], [51.846, 19.474]], c: '#0a0', l, nm: 'Moja ścieżka', up: 1});
      render();
      LAY.pp.fire('click', {latlng: L.latLng(A[0] + 0.001, A[1])});
      LAY.pl.fire('click', {latlng: L.latLng(51.8455, 19.472)});
      o.wlasne = GT.Z.map(e => (e.wl ? 'l' : e.k) + (e.src || '')).join();
      gtPrzelacz({k: 'p', ll: [51.838, 19.468], nm: '', sh: 1}, () => false);
      o.opis = tx();
      gtTap({latlng: L.latLng(51.838, 19.468)});
      await w(300);
      o.shOdzn = GT.Z.some(e => e.sh);
      gtCofnij();
      // układanie
      myPosNow = () => [51.8445, 19.4655];
      kl('Ułóż trasę');
      await w(100);
      o.karta = tx();
      o.typ = [...document.querySelectorAll('.gttyp button')].map(b => b.className.includes('on') + '').join();
      kl('Ułóż');
      await w(300);
      await __gt();
      o.E = [GT.faza, GT.E.length, GT.E[0].nm, GT.E[0].kr, GT.back, GT.E.filter(e => e.k === 's').every(e => e.A !== undefined)];
      o.wynik = tx();
      // meta gdzie indziej, rower
      kl('Zmień start');
      await w(100);
      document.querySelector('.gtk .gtp input').click();
      GT.meta = {t: 'z', z: GT.Z.find(e => e.src === 'pp').z};
      GT.typ = 'r';
      gtKarta();
      o.karta2 = tx();
      kl('Ułóż');
      await w(300);
      await __gt();
      const Z = GT.E[GT.E.length - 1];
      o.meta = [Z.nm, Z.kr, GT.back, GT.seg.some(q => q.w === 'powrot'), GT.E.filter(e => e.src === 'pp').length];
      // powrót do zaznaczania: nic nie ginie, meta nie dubluje się
      kl('Zaznaczam dalej');
      await w(100);
      o.dalej = [GT.faza, GT.Z.length, GT.Z.filter(e => e.src === 'pp').length];
      // szkic
      const d = gtDraft();
      o.szkic = [d.faza, d.Z.length, !/"T"/.test(localStorage.getItem(GT_KEY))];
      o.sel = [getComputedStyle(document.getElementById('map')).userSelect, getComputedStyle(document.querySelector('.gtk b')).userSelect, document.querySelector('.gtk b').dispatchEvent(new Event('selectstart', {bubbles: true, cancelable: true}))];
      return o;
    });
    sprawdz(/Zaplanuj wycieczkę/.test(r.pusto[0]) && r.pusto[1] && r.s1 === 'strue' && r.odzn === 0 && r.cof === 1, JSON.stringify(r));
    sprawdz(r.wlasne === 's,ppp,lpl' && /Zaznaczone: 4 1 szlak · 1 linia · 1 miejsce · 1 punkt pośredni/.test(r.opis) && !r.shOdzn, JSON.stringify(r));
    sprawdz(/Pieszo Rower Start Moja pozycja › Meta tam, gdzie start Zaznaczam dalej Ułóż/.test(r.karta) && r.typ === 'true,false' && r.E.join() === 'trasa,5,Moja pozycja,start,true,true' && /km · ok\./.test(r.wynik), JSON.stringify(r));
    sprawdz(/Meta Moja wiata/.test(r.karta2) && r.meta.join() === 'Moja wiata,meta,false,false,1' && r.dalej.join() === 'zaz,4,1' && r.szkic.join() === 'zaz,4,true', JSON.stringify(r));
    sprawdz(r.sel[0] === 'none' && r.sel[1] === 'none' && r.sel[2] === false && !bledy.length, JSON.stringify([r, bledy]));
  },
  async 'kolejność: pętla bez krzyżowania, miękkie dotknięcie szlaku, bez powtarzania drogi, lepsze wejście'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      const o = {},
        K = Math.cos((51.84 * Math.PI) / 180) * 111195,
        ll = (x, y) => [51.84 + y / 111195, 19.47 + x / K],
        pk = (n, x, y) => ({k: 'p', ll: ll(x, y), nm: n}),
        S = pk('S', 0, 0),
        prosty = (x0, y0, x1, y1) => {
          const P = Array.from({length: 101}, (_, i) => ll(x0 + ((x1 - x0) * i) / 100, y0 + ((y1 - y0) * i) / 100)),
            C = [0];
          for (let i = 1; i < P.length; i++) C.push(C[i - 1] + hav(P[i - 1], P[i]));
          return {P, C, len: C[C.length - 1], d: {r: 'p', c: 'red'}};
        };
      // cztery rogi zaznaczone na krzyż → obwód
      o.obwod = (await gtKolej(S, [pk('C', 2000, 2000), pk('A', 0, 2000), pk('B', 2000, 0)], null)).map(e => e.nm).join('');
      // osiem punktów na okręgu, pomieszane
      const O8 = [3, 0, 6, 1, 5, 2, 7, 4].map(i => pk(String(i), 1500 * Math.cos(((i + 0.5) * Math.PI) / 4.5) - 1500, 1500 * Math.sin(((i + 0.5) * Math.PI) / 4.5)));
      const k8 = (await gtKolej(S, O8, null)).map(e => +e.nm);
      o.okrag = k8.every((v, i) => !i || Math.abs(v - k8[i - 1]) === 1);
      // szlak dotknięty 400 m za punktem: trasa nie idzie do dotknięcia i z powrotem
      const T = prosty(-3000, 500, 6000, 500),
        E = [{...S, kr: 'start'}, {k: 's', id: 1, tap: ll(2400, 500), T}, pk('X', 2000, 700)];
      gtUklad(E, true);
      o.miekko = Math.round(Math.max(E[1].A, E[1].B) - 3000);
      const F = [E[0], {k: 's', id: 1, tap: ll(2400, 500), tw: 1, T}, E[2]];
      gtUklad(F, true);
      o.twardo = Math.round(Math.max(F[1].A, F[1].B) - 3000);
      // powrót tą samą drogą → drugie zapytanie z niechęcią do zajętej
      const zap = [];
      gtDoj = async (a, b, om) => (zap.push(om), {p: om ? [a, ll(1000, 300), b] : [a, b], ok: 1});
      const seg = [
        {t: 'x', a: ll(0, 0), b: ll(2000, 0), p: [ll(0, 0), ll(2000, 0)], ok: 1, tel: 1, len: 2000},
        {t: 'x', a: ll(2000, 0), b: ll(0, 0), p: [ll(2000, 0), ll(0, 0)], ok: 1, tel: 1, len: 2000}
      ];
      await gtOmijaj(seg, () => true);
      o.omija = [zap.length, Array.isArray(zap[0]) && zap[0].length > 20 && /^&nogos=[\d.,|]+$/.test(gtNogos(zap[0])), seg[0].p.length, seg[1].p.length, Math.round(gtPowtorki([ll(0, 0), ll(2000, 0)], [T]).m)];
      // wejście na szlak: droga wprost do końca łączy się z nim dalej niż najbliższe miejsce
      const e = {k: 's', id: 1, T, A: 3000, B: 3600},
        s2 = [
          {t: 'x', a: ll(0, 0), b: ll(0, 500), p: [ll(0, 0), ll(-300, 250), ll(0, 500)], ok: 1, len: 780},
          {t: 's', e, p: gtCut(T, 3000, 3600), len: 600}
        ];
      gtDoj = async (a, b) => ({p: [a, ll(300, 500), b], ok: 1});
      await gtWejscia(s2, () => true);
      o.wejscie = [Math.round(e.A / 10) * 10, e.B, Math.round(s2[0].len / 10) * 10, hav(s2[0].p[s2[0].p.length - 1], s2[1].p[0]) < 1];
      return o;
    });
    sprawdz(/^(ACB|BCA)$/.test(r.obwod) && r.okrag, JSON.stringify(r));
    sprawdz(r.miekko < 2150 && r.twardo >= 2390, JSON.stringify(r));
    sprawdz(r.omija.join() === '1,true,2,3,0' && Math.abs(r.wejscie[0] - 3300) <= 20 && r.wejscie[1] === 3600 && Math.abs(r.wejscie[2] - 580) <= 20 && r.wejscie[3], JSON.stringify(r));
  }
};
