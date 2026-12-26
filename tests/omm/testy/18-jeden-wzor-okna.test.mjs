// v1.72 (pkt 627–634): jeden wzór okna, zwijanie, okno trasy, przycisk Trasa, Wstecz, cofanie, nazwy przy zmianie ikony
import {sprawdz} from '../srodowisko.mjs';
const start = async (page, url) => {
  await page.addInitScript(() => localStorage.setItem('omm-tut', 'karty'));
  await page.goto(url);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    document.querySelectorAll('.dback').forEach(e => e.remove());
    localStorage.setItem('omm-tipy', '0');
    window.__w = ms => new Promise(r => setTimeout(r, ms));
    myPosNow = () => [51.8265, 19.472];
    getMyPos = async () => [51.8265, 19.472];
    map.setView([51.83, 19.475], 14, {animate: false});
    const P0 = Array.from({length: 60}, (_, i) => [51.826 + i * 0.0002, 19.472 + Math.sin(i / 9) * 0.002]);
    window.__trasa = o => {
      const t = {id: uid(), l: TRK.layers[0].id, st: Date.now(), sg: [], noTime: true, up: Date.now(), pts: P0.map((q, i) => [q[0], q[1], 200 + Math.sin(i / 6) * 12, 0]), ...o};
      TRK.items.push(t);
      trkChanged();
      return t;
    };
    window.__ll = L.latLng(51.83, 19.474);
  });
};
export const testy = {
  async 'okno trasy: cztery liczby raz, profil, dawny opis z liczbami, zwijanie dotknięciem mapy i nagłówkiem, zamyka tylko ✕'({page, url}) {
    const bledy = [];
    page.on('pageerror', e => bledy.push(e.message));
    await start(page, url);
    const r = await page.evaluate(async () => {
      const o = {},
        a = __trasa({nm: 'Dawna', ds: '13,9 km · ok. 3 h 50 min · ↑ 104 m ↓ 152 m'}),
        b = __trasa({nm: 'Nowa', wyc: {typ: 'r', len: 12000, up: 90, dn: 80, back: true, E: [], Z: []}}),
        tx = () => document.querySelector('.wyc').innerText.replace(/\s+/g, ' ');
      trkPopup(a, __ll);
      await __w(500);
      o.dawna = [[...document.querySelectorAll('.tstg b')].map(x => x.textContent).join('|'), !!document.querySelector('.wycp svg'), !document.querySelector('.note'), [...document.querySelectorAll('.tbt span')].map(x => x.textContent).join()];
      const K = document.querySelector('.leaflet-popup.skpop'),
        zw = () => K.classList.contains('zw');
      map.fire('click', {latlng: map.getCenter()});
      o.zwija = [zw(), K.querySelector('.okzt').textContent, K.offsetHeight < 100, map.hasLayer(map._popup)];
      map.fire('click', {latlng: map.getCenter()});
      o.dalej = zw();
      document.querySelector('.tph b').click();
      o.rozwija = [zw(), document.querySelectorAll('.dback').length];
      K.querySelector('.okxx').click();
      await __w(300);
      o.zamyka = [!!document.querySelector('.leaflet-popup'), FOCUS];
      trkPopup(b, __ll);
      await __w(300);
      o.nowa = tx();
      // własny opis: liczby z dawnego opisu zostają w danych trasy
      map.closePopup();
      const p = trkDesc(a);
      await __w(100);
      document.querySelector('.dback textarea').value = 'Ładny las';
      document.querySelector('.dback .okb').click();
      await p;
      o.opis = [a.ds, a.wyc.up, a.wyc.dn, trasaOpis(a), cleanTrk(clone(a))];
      return o;
    });
    sprawdz(r.dawna[0] === '13,9 km|3 h 50 min|↑ 104 m|↓ 152 m' && r.dawna[1] && r.dawna[2] && r.dawna[3] === 'Nawiguj,Popraw trasę,Udostępnij,Więcej', JSON.stringify(r));
    sprawdz(r.zwija[0] && r.zwija[1] === '13,9 km · ok. 3 h 50 min · ↑ 104 m ↓ 152 m' && r.zwija[2] && r.zwija[3] && r.dalej, JSON.stringify(r));
    sprawdz(r.rozwija.join() === 'false,0' && !r.zamyka[0] && !r.zamyka[1] && /12,0 km.*Wycieczka|Wycieczka rowerem.*12,0 km.*ok\. rowerem.*↑ 90 m.*↓ 80 m/.test(r.nowa), JSON.stringify(r));
    sprawdz(r.opis.join() === 'Ładny las,104,152,Ładny las,true' && !bledy.length, JSON.stringify([r, bledy]));
  },
  async 'jeden wzór: punkt, pole, miejsce i karta na dole z ✕ i strzałką w tym samym miejscu; jedno okno naraz'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      const l = P.active,
        A = {id: 'pk', t: 'pin', i: '📍', nm: 'Brama', l, p: [[51.83, 19.474]], cr: 1, up: 1},
        B0 = {id: 'pl', t: 'poly', nm: 'Pole', l, c: '#1e88e5', o: 0.4, p: [[51.832, 19.47], [51.833, 19.478], [51.829, 19.48]], cr: 1, up: 1},
        poz = sel => {
          const R = document.querySelector(sel).getBoundingClientRect(),
            x = document.querySelector(sel + ' ' + (/obk/.test(sel) ? '.shx' : '.okxx')).getBoundingClientRect(),
            z = document.querySelector(sel + ' ' + (/obk/.test(sel) ? '.gtc' : '.okxz')).getBoundingClientRect(),
            s = getComputedStyle(document.querySelector(sel));
          return [Math.round(R.left), Math.round(innerWidth - R.right), Math.round(innerHeight - R.bottom), Math.round(R.right - x.right + x.width / 2), Math.round(x.top + x.height / 2 - R.top), Math.round((x.left - z.left) / 4), s.borderTopLeftRadius, getComputedStyle(document.querySelector(sel + ' ' + (/obk/.test(sel) ? '.shx' : '.okxx'))).color].join('|');
        },
        o = {W: []};
      P.items.push(A, B0);
      save();
      render();
      openItemPopup(A, __ll);
      await __w(400);
      o.W.push(poz('.leaflet-popup.skpop'));
      openItemPopup(B0, __ll);
      await __w(500);
      o.W.push(poz('.leaflet-popup.skpop'));
      o.boki = SIDES.getLayers().length;
      coordPopup([51.83, 19.474]);
      await __w(400);
      o.W.push(poz('.leaflet-popup.skpop'));
      o.bokiPo = SIDES.getLayers().length;
      const k = obCard('Las', 'Obszar z mapy');
      await __w(300);
      o.W.push(poz('.obk'));
      o.jedno = [document.querySelectorAll('.leaflet-popup').length, document.querySelectorAll('.obk').length];
      openItemPopup(A, __ll);
      await __w(300);
      o.jedno.push(document.querySelectorAll('.leaflet-popup').length, document.querySelectorAll('.obk').length);
      return o;
    });
    sprawdz(new Set(r.W).size === 1 && /^0\|0\|0\|/.test(r.W[0]) && r.boki === 3 && r.bokiPo === 0 && r.jedno.join() === '0,1,1,0', JSON.stringify(r));
  },
  async 'przycisk Trasa: trzy sposoby, Anuluj w pętli niczego nie zostawia; okna wyboru mają ✕, pytania dwa przyciski'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      const o = {btn: !!document.querySelector('#sklchips .sktr')};
      trasaDlg();
      o.sposoby = [...document.querySelectorAll('.dback .exl b')].map(b => b.textContent).join();
      o.x = [document.querySelectorAll('.dback .dokx').length, getComputedStyle(document.querySelector('.dback .db')).display];
      [...document.querySelectorAll('.dback .exl button')].pop().click();
      await __w(300);
      o.start = document.querySelector('.lpbox .gtwb').textContent;
      [...document.querySelectorAll('.dback .db button')].find(b => b.textContent === 'Anuluj').click();
      await __w(300);
      o.po = [!!mode, !!PLN, document.querySelectorAll('.dback').length].join();
      askYes('Usunąć?\n\nTrafi do kosza.', 'Usuń', true);
      o.pyt = [document.querySelectorAll('.dback .dokx').length, [...document.querySelectorAll('.dback .db button')].map(b => b.textContent).join(), document.querySelector('.dback .dt2').textContent];
      document.querySelector('.dback').remove();
      // potwierdzenie nazwane „Zamknij” nie może zniknąć, a ✕ znaczy „nie” (błąd z próby przed v1.72)
      const q = askYes('Zamknąć trasę bez zapisu?', 'Zamknij');
      await __w(50);
      o.zam = [...document.querySelectorAll('.dback .db button')].filter(b => b.offsetWidth).map(b => b.textContent).join();
      document.querySelector('.dback .dokx').click();
      o.zam += '|' + (await q);
      return o;
    });
    sprawdz(r.zam === 'Anuluj,Zamknij|false', JSON.stringify(r));
    sprawdz(r.btn && r.sposoby === 'Dojedź do celu,Wycieczka,Pętla' && r.x.join() === '1,none' && /Twoja pozycja/.test(r.start) && r.po === 'false,false,0' && r.pyt.join('|') === '1|Anuluj,Usuń|Trafi do kosza.', JSON.stringify(r));
  },
  async 'zapisany przebieg trasy z planera zostaje taki sam; w czasie liczenia Zapisz i Nawiguj nieczynne'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      let n = 0;
      routeAB = async () => (n++, null);
      routeSeg = async (a, b) => (n++, {p: [a, b], road: [], len: 1, tm: 1});
      localStorage.setItem('omm-nav-warianty', '0');
      const t = __trasa({nm: 'Dojazd'}),
        a = t.pts[0],
        b = t.pts[t.pts.length - 1],
        d = P => P.reduce((s, q, i) => (i ? s + hav(P[i - 1], q) : 0), 0);
      t.plan = {w: [{p: [a[0], a[1]]}, {p: [t.pts[30][0], t.pts[30][1]], n: 'Most'}, {p: [b[0], b[1]]}], pr: 'rower', tm: 500};
      planStart(t);
      await __w(1200);
      const o = {d: Math.abs(d(planPath()) - d(t.pts)) < 1};
      PLN.busy = 1;
      planPanel();
      o.busy = [document.querySelector('.rpsv').disabled, document.querySelector('.rpgo').disabled, document.querySelector('#plcard .rpi b').textContent];
      PLN.busy = 0;
      planExit();
      return o;
    });
    sprawdz(r.d && r.busy.join() === 'true,true,Układam trasę…', JSON.stringify(r));
  },
  async 'usunięty obiekt wraca przyciskiem Cofnij; zmiana ikony nie kasuje własnej nazwy; okno śladu wraca po statystykach'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      const A = {id: 'pk', t: 'pin', i: '📍', nm: 'Brama', l: P.active, p: [[51.83, 19.474]], cr: 1, up: 1},
        o = {};
      P.items.push(A);
      save();
      render();
      const p = itemDelete(A);
      await __w(100);
      document.querySelector('.dback .danger').click();
      await p;
      o.us = [P.items.length, TRASH.length];
      document.querySelector('.toast button').click();
      o.wr = [P.items.length, TRASH.length, P.items[0].nm];
      const g = Object.keys(ICONS).find(k => ICONS[k].g === 'grz');
      A.i = g;
      A.nm = ICONS[g].n + 'i';
      setIcon(A, '📍');
      o.nazwa = A.nm === ICONS[g].n + 'i';
      A.i = g;
      A.nm = ICONS[g].n;
      setIcon(A, '📍');
      o.auto = A.nm === undefined;
      const t = __trasa({nm: 'Spacer', a: 'pieszo'});
      delete t.noTime;
      t.pts.forEach((q, i) => (q[3] = i * 20));
      t.up++;
      trkPopup(t, __ll);
      await __w(200);
      [...document.querySelectorAll('.tbt button')].find(b => /Statystyki/.test(b.textContent)).click();
      await __w(200);
      o.st = [!!document.querySelector('.tstats'), !!okSlad()];
      document.querySelector('.tstats .dokx').click();
      await __w(400);
      o.st.push(!!okSlad());
      return o;
    });
    sprawdz(r.us.join() === '0,1' && r.wr.join() === '1,0,Brama' && r.nazwa && r.auto && r.st.join() === 'true,false,true', JSON.stringify(r));
  },
  async 'w widoku Ślady punkt dotknięciem mapy trafia do otwartego śladu; zapisany szlak i wycieczka punktów nie zbierają'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      const t = __trasa({nm: 'Spacer', a: 'pieszo'});
      delete t.noTime;
      t.pts.forEach((q, i) => (q[3] = i * 20));
      viewSetKind('trk');
      trkPopup(t, __ll);
      await __w(200);
      map.closePopup();
      setMode('pin', true);
      await placePoint([51.83, 19.474]);
      return [(t.wp || []).length, t.wp && t.wp[0].p.join()];
    });
    sprawdz(r[0] === 1 && r[1] === '51.83,19.474', JSON.stringify(r));
  }
};
