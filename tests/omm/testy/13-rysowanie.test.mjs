// v163 (pkt 597–607): rysowanie, pola, punkty seriami, okrąg z promieniem, obejście pola, udostępnianie mapy.
import {sprawdz} from '../srodowisko.mjs';

const czekaj = ms => new Promise(r => setTimeout(r, ms));
async function otworz(page, url) {
  await page.addInitScript(() => localStorage.setItem('omm-tut', 'karty'));
  await page.goto(url);
  await czekaj(2500);
}
const stuk = (page, L) =>
  page.evaluate(L => {
    for (const [x, y] of L) {
      const ll = map.containerPointToLatLng([x, y]);
      map.fire('click', {latlng: ll, originalEvent: new MouseEvent('click')});
    }
  }, L);
const przycisk = (page, t) => page.evaluate(t => [...document.querySelectorAll('.dbox button')].find(b => b.textContent.trim() === t).click(), t);

export const testy = {
  async 'pole: długości boków, okno nazwy, podpis na mapie i w pliku kopii'({page, url}) {
    await otworz(page, url);
    await page.evaluate(() => setMode('poly'));
    await stuk(page, [[90, 250], [290, 250], [290, 450], [90, 450]]);
    sprawdz((await page.locator('.sdl').count()) === 4, 'etykiety boków: ' + (await page.locator('.sdl').count()));
    await page.evaluate(() => document.getElementById('done').onclick());
    await czekaj(300);
    await page.keyboard.type('Ziemniaki');
    await przycisk(page, 'Zapisz');
    await czekaj(300);
    const r = await page.evaluate(() => {
      const it = P.items[0],
        c = JSON.parse(JSON.stringify(it));
      cleanItem(c);
      const zly = {...c, lb: 'x'};
      cleanItem(zly);
      return {nm: it.nm, lb: it.lb, c: c.lb, zly: 'lb' in zly, t: document.querySelector('.plb').textContent, s: document.querySelectorAll('.sdl').length};
    });
    sprawdz(r.nm === 'Ziemniaki' && r.lb === true && r.c === true && !r.zly, JSON.stringify(r));
    sprawdz(/^Ziemniaki\d+,\d+ ha$|^Ziemniaki\d+ m²$/.test(r.t.replace(/\u00a0/g, ' ')) && !r.s, 'podpis: ' + JSON.stringify(r));
    // „Bez nazwy” niczego nie traci
    await page.evaluate(() => setMode('line'));
    await stuk(page, [[90, 200], [290, 200]]);
    await page.evaluate(() => document.getElementById('done').onclick());
    await czekaj(200);
    await przycisk(page, 'Bez nazwy');
    await czekaj(200);
    sprawdz((await page.evaluate(() => P.items.length)) === 2, 'linia zapisana bez nazwy');
  },
  async 'podpisy całej warstwy, za mały kształt bez podpisu'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(() => {
      const c = map.getCenter(),
        d = 0.002;
      P.items.push({id: uid(), t: 'poly', p: [[c.lat, c.lng], [c.lat + d, c.lng], [c.lat + d, c.lng + d]], l: P.active, c: '#43a047', o: 0.3, nm: 'Las'});
      render();
      const o = {bez: document.querySelectorAll('.plb').length};
      findL(P.active).l.lb = true;
      map.setView(c, 17, {animate: false});
      render();
      const v = () => document.querySelector('.plb').style.visibility;
      o.z = document.querySelectorAll('.plb').length;
      o.duzy = v();
      map.setView(c, 9, {animate: false});
      render();
      o.maly = v();
      return o;
    });
    sprawdz(r.bez === 0 && r.z === 1 && r.duzy === '' && r.maly === 'hidden', JSON.stringify(r));
  },
  async 'okrąg: promień z klawiatury dokładny, dotknięcie zmienia promień, zapis dopiero ✓'({page, url}) {
    await otworz(page, url);
    const J = await page.evaluate(() => ['500', '0,5 km', '1 200', 'abc', '0', '2km'].map(parseLen));
    sprawdz(JSON.stringify(J) === '[500,500,1200,null,null,2000]', 'długości: ' + JSON.stringify(J));
    await page.evaluate(() => setMode('circle'));
    await stuk(page, [[196, 400], [260, 400], [280, 400]]);
    sprawdz(await page.evaluate(() => mode === 'circle' && cur.length === 2 && !P.items.length), 'okrąg jeszcze niezapisany');
    await page.evaluate(() => void document.getElementById('rbtn').onclick(new MouseEvent('click')));
    await czekaj(300);
    await page.fill('.dbox input', '500');
    await przycisk(page, 'OK');
    await czekaj(1200);
    const et = await page.evaluate(() => document.querySelector('.sdl').textContent);
    await page.evaluate(() => document.getElementById('done').onclick());
    await czekaj(200);
    const r = await page.evaluate(() => [P.items.length, P.items[0].r]);
    sprawdz(r[0] === 1 && r[1] === 500 && et.replace(/\u00a0/g, ' ') === '500 m', JSON.stringify([r, et]));
  },
  async 'punkty: jeden domyślnie, potem kolejne takie same aż do ✓'({page, url}) {
    await otworz(page, url);
    await page.evaluate(() => ((pinIcon = '🔥'), setMode('pin', true)));
    await stuk(page, [[150, 350]]);
    await czekaj(400);
    sprawdz(await page.evaluate(() => !mode && P.items.length === 1 && !!document.querySelector('.serb')), 'jeden punkt i przycisk serii');
    await page.evaluate(() => ((P.items[0].nm = 'Borowik'), document.querySelector('.serb').click()));
    await stuk(page, [[220, 420], [260, 300]]);
    const r = await page.evaluate(() => [P.items.map(i => i.i + i.nm + i.l).filter((x, i, a) => x === a[0]).length, mode, document.getElementById('fin').classList.contains('quick')]);
    sprawdz(r[0] === 3 && r[1] === 'pin' && !r[2], JSON.stringify(r));
    await page.evaluate(() => (document.getElementById('undo').onclick(), document.getElementById('done').onclick()));
    sprawdz(await page.evaluate(() => P.items.length === 2 && !mode && !SERIA), 'cofnięcie i koniec serii');
  },
  async 'obejście pola: + moja pozycja i zamknięty ślad'({page, url}) {
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({latitude: 50, longitude: 19, accuracy: 4});
    await otworz(page, url);
    const r = await page.evaluate(async () => {
      const o = {},
        K = [[50, 19], [50, 19.001], [50.001, 19.001]],
        g0 = getMyPos;
      setMode('poly');
      let k = 0;
      getMyPos = async () => [...K[k], 4];
      await addMyPos();
      await addMyPos(); // to samo miejsce – bez drugiego punktu
      o.raz = cur.length;
      for (k = 1; k < 3; k++) await addMyPos();
      o.n = cur.length;
      getMyPos = g0;
      setMode(null);
      const pts = [];
      for (let i = 0; i <= 80; i++) {
        const s = Math.floor(i / 20) % 4,
          f = (i / 20) % 1,
          q = [[0, f], [f, 1], [1, 1 - f], [1 - f, 0]][s];
        pts.push([50 + q[0] * 0.002, 19 + q[1] * 0.003, 200, i * 10]);
      }
      trkToField({id: uid(), nm: 'Obejście', pts});
      return o;
    });
    sprawdz(r.raz === 1 && r.n === 3, JSON.stringify(r));
    await czekaj(400);
    await page.evaluate(() => [...document.querySelectorAll('.dbox button')].find(b => b.textContent.includes('Warstwa 1')).click());
    await czekaj(600);
    const p = await page.evaluate(() => [P.items[0].t, P.items[0].p.length, Math.round(area(P.items[0].p))]);
    sprawdz(p[0] === 'poly' && p[1] === 4 && Math.abs(p[2] - 47700) < 700, JSON.stringify(p));
  },
  async 'okienko kształtu: Edytuj główne; trasa nadal Nawiguj; podpisy przycisków znikają'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(() => {
      const c = map.getCenter(),
        p = [[c.lat, c.lng], [c.lat + 0.001, c.lng], [c.lat, c.lng + 0.001]],
        o = {},
        akc = () => [...document.querySelectorAll('.tbt1 > button')].map(b => b.textContent.trim() + (b.classList.contains('okb') ? '*' : ''));
      const A = {id: uid(), t: 'poly', p, l: P.active, c: '#e53935', o: 0.3},
        B = {id: uid(), t: 'line', p, l: P.active, c: '#e53935', o: 1, rt: {pr: 'x'}};
      P.items.push(A, B);
      render();
      openItemPopup(A, c);
      o.pole = akc();
      o.pop = document.body.classList.contains('popon');
      map.closePopup();
      o.po = document.body.classList.contains('popon');
      openItemPopup(B, c);
      o.trasa = akc().slice(-4); // poprzednie okienko jeszcze gaśnie
      return o;
    });
    sprawdz(r.pole.join() === 'Edytuj*,Kolor,Nawiguj,Więcej', JSON.stringify(r));
    sprawdz(r.trasa[0] === 'Nawiguj*' && r.pop && !r.po, JSON.stringify(r));
  },
  async 'te same narzędzia w obu trybach, Udostępnij mapę i wymiary w CSV'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {n: drawList().slice().sort().join()};
      P.items.push({id: uid(), t: 'circle', p: [[50, 19]], r: 100, l: P.active, c: '#e53935', o: 0.3});
      o.csv = toCSV(P.items).split('\r\n')[1];
      mapShareDlg(P.items, 'X', true);
      await w(200);
      o.f = [...document.querySelectorAll('.exl button')].map(b => b.dataset.f).join();
      return o;
    });
    sprawdz(r.n === 'arrow,call,circle,dot,legend,line,num,poly,seg,text', r.n);
    sprawdz(r.csv.includes('31415,9;628,3'), r.csv);
    sprawdz(r.f === 'print,KML,GPX,CSV,GeoJSON', r.f);
  }
};
