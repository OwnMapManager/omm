// v1.67 (pkt 614): rozmyta mapa mimo zasięgu – kafle, na które serwer nie odpowiedział, i kafle z błędem są pobierane
// ponownie; warstwa, która została na innym zbliżeniu niż mapa, ustawiana od nowa.
import {sprawdz} from '../srodowisko.mjs';

const czekaj = ms => new Promise(r => setTimeout(r, ms));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
export const testy = {
  async 'kafel bez odpowiedzi i z błędem – pobrany ponownie, zbliżenie warstwy pilnowane'({page, url}) {
    const ile = new Map();
    await page.route(/kafle\.test/, r => {
      const u = r.request().url().split('?')[0],
        n = (ile.get(u) || 0) + 1;
      ile.set(u, n);
      if (n > 1) return r.fulfill({contentType: 'image/png', body: PNG});
      if (ile.size % 2) return r.abort(); // błąd
      // co drugi: brak odpowiedzi
    });
    await page.addInitScript(() => localStorage.setItem('omm-tut', 'karty'));
    await page.goto(url);
    await czekaj(2000);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {};
      map.setView([51.8, 19.4], 13, {animate: false});
      const l = L.tileLayer('https://kafle.test/{z}/{x}/{y}.png', {maxZoom: 21, maxNativeZoom: 19});
      map.removeLayer(curBase);
      curBase = l.addTo(map);
      await w(800);
      const s = () => kafStan(l);
      o.przed = [s().n, s().ok, navTilesOk()];
      Object.values(l._tiles).forEach(t => (t.el._od -= 9000)); // minęło 9 s
      o.ile = kafPilnuj();
      await w(800);
      o.po = [s().n, s().ok, navTilesOk()];
      // warstwa zostaje na starym zbliżeniu (np. przerwana animacja) – po dwóch sprawdzeniach wraca
      l._tileZoom = 11;
      kafPilnuj();
      kafPilnuj();
      o.z = l._tileZoom;
      return o;
    });
    sprawdz(r.przed[0] > 3 && r.przed[1] === 0 && !r.przed[2], JSON.stringify(r));
    sprawdz(r.ile === r.przed[0] && r.po[1] === r.po[0] && r.po[2] && r.z === 13, JSON.stringify(r));
  }
};
