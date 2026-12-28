// v1.73 (pkt 646, 647): podpisy pod ikonami, REC i nawigacja bez zmian; każde okienko da się zamknąć
import {sprawdz} from '../srodowisko.mjs';
const start = async (page, url) => {
  await page.addInitScript(() => localStorage.setItem('omm-tut', 'karty'));
  await page.goto(url);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    document.querySelectorAll('.dback').forEach(e => e.remove());
    localStorage.setItem('omm-tipy', '0');
  });
};
const w = ms => new Promise(r => setTimeout(r, ms));
export const testy = {
  async 'podpis mieści się w kropli, plakietka GPS na środku, REC jak dotąd, w nawigacji bez podpisów'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      GPSI.last = {acc: 8, t: Date.now()};
      watching = 1;
      sklChips();
      await new Promise(r => setTimeout(r, 200));
      gpsAccUi();
      const o = {};
      o.obok = document.querySelectorAll('.skllb').length;
      o.uciete = [...document.querySelectorAll('.sklchip .skcn')].filter(e => e.scrollWidth > e.clientWidth || e.getBoundingClientRect().width > 42).map(e => e.textContent);
      const c = document.querySelector('.skgps').getBoundingClientRect(),
        g = document.querySelector('.skgps .gacc').getBoundingClientRect(),
        t = document.querySelector('.skgps .skcn');
      o.gps = [t && t.textContent, Math.abs(c.x + c.width / 2 - g.x - g.width / 2) < 1, g.y >= t.getBoundingClientRect().bottom - 1, g.right <= innerWidth];
      GPSI.last.acc = 120; gpsAccUi();
      o.gps99 = document.querySelector('.skgps .gacc').getBoundingClientRect().right <= innerWidth;
      const R = document.querySelector('.sklrec');
      o.rec = [!R.querySelector('.skcn'), $('sklrl').textContent.trim(), $('sklrl').style.display !== 'none'];
      document.body.classList.add('navon');
      sklChips();
      o.nav = [document.querySelectorAll('.skcn').length, getComputedStyle(document.querySelector('.sklglass')).backgroundColor.includes('0.66')];
      document.body.classList.remove('navon');
      sklChips();
      return o;
    });
    sprawdz(r.obok === 0 && !r.uciete.length, 'podpisy: ' + JSON.stringify(r));
    sprawdz(r.gps[0] === 'Pozycja' && r.gps.slice(1).every(Boolean) && r.gps99, 'Pozycja i plakietka: ' + JSON.stringify(r.gps));
    sprawdz(r.rec[0] && r.rec[1] === 'REC' && r.rec[2], 'REC bez zmian: ' + JSON.stringify(r.rec));
    sprawdz(r.nav[0] === 0 && r.nav[1], 'nawigacja bez zmian: ' + JSON.stringify(r.nav));
  },
  async 'listy nad „Moje”: ✕ zamyka, dotknięcie obok zamyka i niczego nie klika'({page, url}) {
    await start(page, url);
    const L = {mapy: ["menuOpen('moje')", "$('mtitle').click()"], kategorie: ["menuOpen('slady')", 'trkCatMenu()'], tryb: ["menuOpen('moje')", "void modeSwitch($('modeb'))"], kopia: ["menuOpen('moje')", "$('projb').onclick()"]};
    for (const k in L) {
      const otw = async () => {
        await page.evaluate(L[k][0]);
        await w(350);
        await page.evaluate(L[k][1]);
        await w(150);
      };
      await otw();
      const x = await page.evaluate(() => {
        const b = document.querySelector('#xmenu .okgl .shx'),
          r = b.getBoundingClientRect(),
          m = $('xmenu').getBoundingClientRect();
        return {x: r.x + r.width / 2, y: r.y + r.height / 2, ok: r.width >= 44 && r.height >= 44 && r.right <= m.right + 1 && m.right - r.right < 24, on: $('xmenu').style.display};
      });
      sprawdz(x.ok && x.on === 'block', k + ': ✕ w prawym górnym rogu ' + JSON.stringify(x));
      await page.mouse.click(x.x, x.y);
      sprawdz((await page.evaluate(() => $('xmenu').style.display)) === 'none', k + ': ✕ zamyka');
      await otw();
      const q = await page.evaluate(() => {
        const m = $('xmenu').getBoundingClientRect(),
          t = TAB;
        window.__kl = 0;
        $('sheet').addEventListener('click', () => window.__kl++);
        return {t, y: m.top > 60 ? 25 : Math.min(innerHeight - 20, m.bottom + 60)};
      });
      await page.mouse.click(230, q.y);
      await w(100);
      const p = await page.evaluate(() => [$('xmenu').style.display, $('sheet').style.display, TAB, __kl]);
      sprawdz(p[0] === 'none' && p[1] === 'flex' && p[2] === q.t && p[3] === 0, k + ': dotknięcie obok ' + JSON.stringify([p, q]));
    }
  },
  async 'komunikat, zdjęcie, zapis nagrania i karty startowe: ✕ i Wstecz'({page, url}) {
    await start(page, url);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {},
        D = () => [...document.querySelectorAll('.dback')],
        wstecz = () => D().pop().dispatchEvent(new MouseEvent('click', {bubbles: true})),
        x = () => D().pop().querySelector('.dokx');
      let v = 0;
      tell('Uwaga').then(() => v++);
      wstecz();
      await w(30);
      o.tell = [v, D().length];
      let f = 'nic';
      fotoDlg({refs: ['x'], more: 0, pos: [51.83, 19.47]}).then(q => (f = q));
      await w(60);
      const X = !!x();
      wstecz();
      await w(60);
      o.foto = [X, D().length, f];
      wstecz(); // „Usunąć to zdjęcie?” → nie
      await w(60);
      o.foto2 = [D().length, f];
      x().click();
      await w(60);
      D().pop().querySelector('.danger').click();
      await w(60);
      o.foto3 = [D().length, f];
      startCards();
      await w(60);
      o.karty = [!!x(), D().length];
      wstecz();
      await w(60);
      o.karty2 = D().length;
      filterDlg();
      o.filtr = !!x();
      x().click();
      o.filtr2 = D().length;
      return o;
    });
    sprawdz(r.tell.join() === '1,0', 'komunikat: ' + r.tell);
    sprawdz(r.foto.join() === 'true,2,nic' && r.foto2.join() === '1,nic' && r.foto3[0] === 0 && r.foto3[1] === null, 'zdjęcie: ' + JSON.stringify(r));
    sprawdz(r.karty.join() === 'true,1' && r.karty2 === 0 && r.filtr && r.filtr2 === 0, 'karty i filtr: ' + JSON.stringify(r));
  }
};
