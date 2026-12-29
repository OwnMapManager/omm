// v1.74 (pkt 637): rysunek nie znika bez pytania, ślady z kopii po nieudanym zapisie, pole ze skrzyżowanymi bokami
import {sprawdz} from '../srodowisko.mjs';
const start = async (page, url) => {
  await page.addInitScript(() => {
    localStorage.setItem('omm-tut', 'karty');
    localStorage.setItem('omm-tipy', '0');
  });
  await page.goto(url);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    document.querySelectorAll('.dback').forEach(e => e.remove());
    window.__w = ms => new Promise(r => setTimeout(r, ms));
    window.__pk = L => L.forEach(p => (cur.push(p), preview()));
    window.__b = t => [...document.querySelectorAll('.dback:last-of-type button')].find(b => b.textContent.trim() === t);
    window.__K = [[51.83, 19.47], [51.831, 19.47], [51.831, 19.472], [51.83, 19.472]];
  });
};
export const testy = {
  async 'zaczęty rysunek i pomiar: ✕, Wstecz i inne narzędzie pytają; Rysuj dalej, Zapisz, Porzuć'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      const o = {},
        D = () => document.querySelectorAll('.dback').length,
        n0 = P.items.length;
      setMode('poly');
      __pk(__K.slice(0, 1));
      $('cancel').click();
      o.jeden = [D(), cur.length, mode]; // jeden punkt – bez pytania
      __pk(__K);
      $('cancel').click();
      o.pyta = [D(), cur.length, !!__b('Zapisz'), !!__b('Porzuć'), !!__b('Rysuj dalej')];
      __b('Rysuj dalej').click();
      await __w(20);
      o.dalej = [D(), cur.length, mode];
      rysPyt(() => setMode(null)); // to samo robi Wstecz
      document.querySelector('.dback').dispatchEvent(new MouseEvent('click', {bubbles: true})); // drugie Wstecz = rysuj dalej
      await __w(20);
      o.wstecz = [D(), cur.length, mode];
      openMenu('data', document.body);
      await __w(50);
      const lin = [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === LABEL.measure);
      lin.click();
      await __w(50);
      o.inne = [mode, cur.length, !!__b('Porzuć')];
      __b('Zapisz').click();
      await __w(100);
      o.zapis = [P.items.length - n0, mode, cur.length];
      document.querySelectorAll('.dback').forEach(e => e.remove());
      setMode('poly');
      __pk(__K);
      $('cancel').click();
      __b('Porzuć').click();
      await __w(30);
      o.porzuc = [mode, cur.length, P.items.length - n0, D()];
      setMode('measure');
      __pk(__K.slice(0, 2));
      rysPyt(() => setMode(null));
      o.pom2 = [D(), mode];
      setMode('marea');
      __pk(__K);
      $('cancel').click();
      o.pom = [!!__b('Pokaż wynik'), !!__b('Mierz dalej')];
      __b('Porzuć').click();
      await __w(30);
      o.pomKon = [mode, cur.length];
      // poprawianie kształtu
      const it = P.items[P.items.length - 1],
        p0 = JSON.stringify(it.p);
      startEdit(it);
      $('cancel').click();
      o.edBez = [mode, D()];
      startEdit(it);
      edit.hist.push(editSnap(it));
      it.p[0] = [51.8295, 19.47];
      $('cancel').click();
      o.ed = [D(), mode];
      __b('Porzuć').click();
      await __w(30);
      o.edKon = [mode, JSON.stringify(it.p) === p0];
      return o;
    });
    sprawdz(r.jeden.join() === '0,0,poly', 'jeden punkt: ' + r.jeden);
    sprawdz(r.pyta.join() === '1,4,true,true,true' && r.dalej.join() === '0,4,poly' && r.wstecz.join() === '0,4,poly', 'pytanie: ' + JSON.stringify(r));
    sprawdz(r.inne.join() === 'poly,4,true' && r.zapis[0] === 1 && r.zapis[1] === null, 'inne narzędzie i Zapisz: ' + JSON.stringify([r.inne, r.zapis]));
    sprawdz(r.porzuc.join() === ',0,1,0', 'Porzuć kończy: ' + JSON.stringify(r.porzuc));
    sprawdz(r.pom2.join() === '0,' && r.pom.every(Boolean) && r.pomKon.join() === ',0', 'pomiar: ' + JSON.stringify([r.pom2, r.pom, r.pomKon]));
    sprawdz(r.edBez.join() === ',0' && r.ed.join() === '1,edit' && r.edKon[0] === null && r.edKon[1], 'poprawianie: ' + JSON.stringify([r.edBez, r.ed, r.edKon]));
  },
  async 'pole ze skrzyżowanymi bokami: suma części i ostrzeżenie; zwykłe pola bez zmian'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(() => {
      const [a, b, c, d] = __K,
        o = {},
        pr = (x, y) => Math.abs(x / y - 1) < 0.003;
      const zw = [a, b, c, d],
        os = [a, c, b, d]; // ósemka z prostokąta: dwa trójkąty, razem połowa
      o.zw = [area(zw) === area1(zw), krzyzuje(zw)];
      o.os = [area1(os) < 5, pr(area(os), area(zw) / 2), krzyzuje(os)];
      const L = [a, b, c, d, [51.8303, 19.4712], [51.8305, 19.4708]];
      o.wkl = [Math.abs(area(L) - area1(L)) < 1e-6, krzyzuje(L)]; // wklęsłe, bez przecięć
      const kol = Array.from({length: 200}, (_, i) => [51.83 + 0.001 * Math.sin(i / 200 * 6.283185), 19.47 + 0.0016 * Math.cos(i / 200 * 6.283185)]);
      const t0 = performance.now();
      o.kolo = [Math.abs(area(kol) / area1(kol) - 1) < 1e-9, krzyzuje(kol)];
      o.ms = performance.now() - t0;
      setMode('marea');
      __pk(os);
      o.txt = $('itx').textContent;
      cur = [];
      setMode(null);
      return o;
    });
    sprawdz(r.zw[0] && !r.zw[1] && r.os.every(Boolean) && r.wkl[0] && !r.wkl[1] && r.kolo[0] && !r.kolo[1] && r.ms < 60 && /krzyżują/.test(r.txt), JSON.stringify(r));
  },
  async 'ślady: nieudany zapis w bazie nie gubi zmian po ponownym uruchomieniu; bez odczytu bazy nic nie jest nadpisane'({page, url}) {
    await start(page, url);
    const tr = (id, up) => ({id, nm: id, l: null, st: up, up, cr: up, sg: [], pts: [[51.83, 19.47, 200, 0], [51.831, 19.471, 200, 60], [51.832, 19.472, 200, 120]]});
    await page.evaluate(async t => {
      TRK.items.push({...t, l: TRK.layers[0].id});
      await trkSave();
    }, tr('stary', 1e12));
    // baza odmawia zapisu – zmiana idzie do kopii
    const a = await page.evaluate(async t => {
      const set0 = IDB.set;
      IDB.set = async () => {
        throw new Error('pełno');
      };
      TRK.items.push({...t, l: TRK.layers[0].id});
      const ok = await trkSave();
      IDB.set = set0;
      return [ok, !!localStorage.getItem('omm-slady'), trkStore];
    }, tr('nowy', 2e12));
    sprawdz(a.join() === 'true,true,idb', 'kopia: ' + a);
    await page.reload();
    await page.waitForTimeout(3500);
    const b = await page.evaluate(async () => [TRK.items.map(t => t.id).sort().join(), (await IDB.get('slady')).items.length, localStorage.getItem('omm-slady')]);
    sprawdz(b[0] === 'nowy,stary' && b[1] === 2 && b[2] === null, 'po uruchomieniu: ' + JSON.stringify(b));
    // uruchomienie, w którym bazy nie da się odczytać: nowy ślad do kopii, baza nietknięta, potem połączenie
    const c = await page.evaluate(async t => {
      const T = TRK;
      TRK = {v: 1, active: null, layers: [{id: 'x9', name: 'Pieszo', c: '#e53935', vis: true}], items: [{...t, l: 'x9'}]};
      trkStore = 'ls';
      await trkSave();
      const n = (await IDB.get('slady')).items.length;
      const w = trkScal(await IDB.get('slady'), JSON.parse(localStorage.getItem('omm-slady')));
      return [n, w.items.map(t => t.id).sort().join(), w.items.every(t => w.layers.some(l => l.id === t.l))];
    }, tr('trzeci', 3e12));
    sprawdz(c.join('|') === '2|nowy,stary,trzeci|true', 'połączenie: ' + JSON.stringify(c));
    const d = await page.evaluate(() => {
      const S = (id, up) => ({id, up}),
        T = (zap, ...it) => ({zap, layers: [], items: it});
      return [
        trkScal(T(5, S('a', 1)), T(3, S('b', 2))).items.map(t => t.id).join(), // starsza kopia – pomijana
        trkScal(T(5, S('a', 1)), T(9)).items.length, // nowsza, pełna kopia (usunięcie) wygrywa
        trkScal(T(0, S('a', 10)), T(0, S('b', 5), S('c', 20))).items.map(t => t.id).join() // dawne kopie bez znacznika
      ];
    });
    sprawdz(d.join('|') === 'a|0|a,c', 'wybór: ' + JSON.stringify(d));
  },
  async 'nieudany zapis mapy: okno, potem krótki komunikat za każdym razem; w nagrywaniu bez okna'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      const set0 = Storage.prototype.setItem,
        o = {},
        D = () => document.querySelectorAll('.dback').length,
        T = () => !!document.querySelector('.toast');
      Storage.prototype.setItem = function (k, v) {
        if (k === 'mapa-v2') throw new DOMException('x', 'QuotaExceededError');
        return set0.call(this, k, v);
      };
      o.a = [save(), D()];
      document.querySelectorAll('.dback').forEach(e => e.remove());
      o.b = [save(), D(), T()];
      document.querySelectorAll('.toast').forEach(e => e.remove());
      o.c = [save(), D(), T()];
      zapZle = 0;
      TRN = {};
      o.d = [save(), D()];
      TRN = null;
      Storage.prototype.setItem = set0;
      zapZle = Date.now();
      o.e = [save(), zapZle];
      return o;
    });
    sprawdz(r.a.join() === 'false,1' && r.b.join() === 'false,0,true' && r.c.join() === 'false,0,true' && r.d.join() === 'false,0' && r.e.join() === 'true,0', JSON.stringify(r));
  }
};
