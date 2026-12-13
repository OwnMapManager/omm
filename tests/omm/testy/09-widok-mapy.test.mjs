// v157 (pkt 560): zepsuty widok mapy (12.12 po zapisie śladu: środek/zoom NaN, „infinite number of tiles”, zły widok
// zapamiętany i wczytany przy starcie) – strażnik ruchów mapy, zakresy widoku i samonaprawa
import {sprawdz} from '../srodowisko.mjs';

export const testy = {
  async 'dopasowanie przy mapie bez rozmiaru i z wielkimi marginesami nie psuje widoku'({page, url}) {
    await page.goto(url);
    await new Promise(r => setTimeout(r, 2500));
    const r = await page.evaluate(async () => {
      const B = L.latLngBounds([[51.75, 19.45], [51.78, 19.5]]);
      // wielkie marginesy (więcej niż ekran)
      map.fitBounds(B, {paddingTopLeft: [300, 600], paddingBottomRight: [300, 600], animate: false});
      const c1 = map.getCenter(),
        z1 = map.getZoom();
      // mapa bez rozmiaru (jak przy przejściu między ekranami)
      const el = document.getElementById('map'),
        h0 = el.style.height;
      el.style.height = '0px';
      map.invalidateSize(false);
      map.fitBounds([[50.0, 19.9], [50.1, 20.0]], {padding: [40, 40], animate: false});
      const c2 = map.getCenter();
      el.style.height = h0;
      map.invalidateSize(false);
      await new Promise(r => setTimeout(r, 400));
      const c3 = map.getCenter();
      // błędne punkty
      map.setView([NaN, 19], 10);
      map.panTo({lat: undefined, lng: 1});
      map.flyTo([10, 1668269880], 5);
      const c4 = map.getCenter();
      return {ok1: isFinite(c1.lat) && isFinite(z1), ok2: isFinite(c2.lat), lat3: c3.lat, ok4: isFinite(c4.lat) && Math.abs(c4.lng) <= 180};
    });
    sprawdz(r.ok1, 'wielkie marginesy zepsuły widok');
    sprawdz(r.ok2, 'dopasowanie przy mapie bez rozmiaru zepsuło widok');
    sprawdz(r.lat3 > 49.9 && r.lat3 < 50.2, `po odzyskaniu rozmiaru mapa nie dopasowała się do obszaru: ${r.lat3}`);
    sprawdz(r.ok4, 'błędny punkt przesunął mapę');
  },
  async 'zepsuty widok: samonaprawa i bez zapamiętania'({page, url}) {
    await page.goto(url);
    await new Promise(r => setTimeout(r, 2500));
    const r = await page.evaluate(async () => {
      map.setView([51.77, 19.46], 13, {animate: false});
      await new Promise(r => setTimeout(r, 300));
      const good = localStorage.getItem('mapa-view');
      // psujemy stan mapy od środka (jak 12.12)
      map._lastCenter = null;
      map._pixelOrigin = L.point(NaN, NaN);
      map._zoom = NaN;
      // strażnik co 2 s wykrywa zepsuty środek i wraca do ostatniego dobrego widoku
      await new Promise(r => setTimeout(r, 2500));
      const c = map.getCenter();
      return {good, saved: localStorage.getItem('mapa-view'), lat: c.lat, z: map.getZoom(), vOk: viewOk({c: [-90, 1668269880], z: 5})};
    });
    sprawdz(!r.vOk, 'widok „-90, 1668269880” uznany za dobry');
    sprawdz(r.saved === r.good, `zepsuty widok zapamiętany: ${r.saved}`);
    sprawdz(Math.abs(r.lat - 51.77) < 0.01 && r.z === 13, `brak powrotu do ostatniego dobrego widoku: ${r.lat} z${r.z}`);
  }
};
