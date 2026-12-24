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
      GT.E.push({k: 'p', ll: S, nm: 'Start'});
      gtLicz();
      await __gt();
      o.pas1 = document.querySelector('.gtbar').textContent;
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
      o.karta1 = document.querySelector('.gtk').innerText.replace(/\s+/g, ' ');
      o.prof = !!document.querySelector('.gtk .obp') && GT.prof.e.length > 20;
      // bez powrotu
      document.querySelector('.gtp input').click();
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
    sprawdz(r.mode === 'gt' && r.baza === 'Mapa offline' && r.sty === 'turyst' && /Skąd ruszasz/.test(r.pas) && r.karta && /Start wybrany/.test(r.pas1), JSON.stringify(r));
    sprawdz(/^dojscie,s,(przejscie,)?powrot$/.test(r.seg) && r.obejmuje && r.wej[0] < 60 && r.wej[1] < 60 && r.br >= 2 && r.pasek, JSON.stringify(r));
    sprawdz(r.uch >= 1 && /km · ok\. .*powrót do startu.*Start start.*żółty.*Meta.*powrót dobrany przez OMM.*Powrót do startu Zapisz Nawiguj/.test(r.karta1) && r.prof, JSON.stringify(r));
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
      if (document.querySelectorAll('.dback').length > dlg0) document.querySelector('.dback .db button, .dback button').click();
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
      const n = TRK.items.length;
      gtZapisz();
      await w(200);
      [...document.querySelectorAll('.dback button')].find(b => /›/.test(b.textContent)).click();
      await w(300);
      [...document.querySelectorAll('.dback button')].find(b => /^(OK|Zapisz|Gotowe)/.test(b.textContent.trim())).click();
      await w(300);
      const t = TRK.items[TRK.items.length - 1];
      o.zap = [TRK.items.length - n, t.noTime, t.pts.length > 5, t.pts[3][2] > 100, /km · ok\./.test(t.ds), /^A – B/.test(t.nm)];
      o.po = [mode, !!GT, document.querySelectorAll('.gtk, .gtbar').length, localStorage.getItem(GT_KEY), $('info').style.display];
      return o;
    });
    sprawdz(r.wej && r.pkt && r.inny && r.szkic === 4 && r.bezT && r.siec, JSON.stringify(r));
    sprawdz(r.zap.join() === '1,true,true,true,true,true' && r.po.join() === ',false,0,,none', JSON.stringify(r));
  }
};
