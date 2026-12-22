// v161 (pkt 575–592): wznowienie nawigacji po restarcie, kamery raz na skrzyżowanie i z kierunkiem, prywatność dziennika,
// Szukaj z wierszem adresu, pomiar z „Zapisz na mapie”, nazwa nowego punktu, brak zasłaniających podpowiedzi.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, sprawdz} from '../srodowisko.mjs';

const czekaj = ms => new Promise(r => setTimeout(r, ms));
async function otworz(page, url, init) {
  await page.addInitScript(() => localStorage.setItem('omm-tut', 'karty'));
  if (init) await page.addInitScript(init);
  await page.goto(url);
  await czekaj(2500);
}
export const testy = {
  // dwie funkcje o tej samej nazwie w jednym pliku: druga po cichu zasłania pierwszą (tak zepsuło się wznowienie w v147)
  async 'brak powtórzonych nazw funkcji'() {
    const s = fs.readFileSync(path.join(ROOT, 'app/omm.html'), 'utf8'),
      n = {};
    for (const m of s.matchAll(/^(?:async )?function\*? ([\w$]+)\(/gm)) n[m[1]] = (n[m[1]] || 0) + 1;
    const p = Object.keys(n).filter(k => n[k] > 1);
    sprawdz(!p.length, 'powtórzone funkcje: ' + p.join(', '));
  },
  async 'nawigacja wraca po zamknięciu aplikacji (pytanie i Kontynuuj)'({page, url}) {
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({latitude: 50.06, longitude: 19.931, accuracy: 5});
    await otworz(page, url, () => {
      if (sessionStorage.getItem('raz')) return;
      sessionStorage.setItem('raz', '1');
      const P = [];
      for (let k = 0; k <= 20; k++) P.push([50.06, 19.93 + k * 0.0007]);
      localStorage.setItem('omm-nav-stan', JSON.stringify({to: P[20], name: 'Cel testowy', path: P, prof: 'foot', t: Date.now() - 60000}));
    });
    await czekaj(2500);
    const q = await page.evaluate(() => (document.querySelector('.dback') || {}).textContent || '');
    sprawdz(/Cel testowy/.test(q), 'brak pytania o wznowienie: „' + q.slice(0, 80) + '”');
    await page.getByText('Kontynuuj', {exact: true}).click();
    await czekaj(800);
    const r = await page.evaluate(() => ({nav: !!NAV, nm: NAV && NAV.name, dz: diagAll().some(e => /Cel testowy/.test(e.m + (e.d || ''))), log: diagAll().slice(-4).map(e => e.m)}));
    sprawdz(r.nav && r.nm === 'Cel testowy', 'nawigacja nie wróciła: ' + JSON.stringify(r));
    sprawdz(!r.dz, 'nazwa celu w dzienniku');
  },
  async 'kamery: jedno ostrzeżenie na skrzyżowanie, kierunek jazdy'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(() => {
      const P = [],
        me = {};
      for (let k = 0; k <= 200; k++) P.push([50.06, 19.93 + k * 0.00014]); // na wschód, co ok. 10 m
      const at = (k, d = 0) => [50.06 + d, 19.93 + k * 0.00014],
        ile = db => (navCamBuild(me, P, {cam: [], avg: [], red: [], ...db}, 't'), me.cams.map(c => c.k + (c.v || '')).join(','));
      return {
        skrz: ile({red: [at(50, 0.0001), at(53, -0.0001), at(56, 0.0001), at(58)]}),
        dwa: ile({red: [at(50), at(90)]}),
        zgodnie: ile({red: [[...at(50), 90]], cam: [[...at(100), 70, 85]]}),
        przeciw: ile({red: [[...at(50), 270], [...at(51), 0]], cam: [[...at(100), 70, 265]]}),
        para: ile({cam: [[...at(100, 0.0001), 0], [...at(102), 50]]}),
        osm: camFromOsm([
          {type: 'node', id: 1, lat: 50.06, lon: 19.93},
          {type: 'node', id: 2, lat: 50.06, lon: 19.932},
          {type: 'relation', id: 3, tags: {enforcement: 'maxspeed', maxspeed: '50'}, members: [{type: 'node', ref: 1, role: 'from'}, {type: 'node', ref: 2, role: 'device'}]}
        ]).cam[0]
      };
    });
    sprawdz(r.skrz === 'red', 'cztery urządzenia na skrzyżowaniu = jedno ostrzeżenie: ' + r.skrz);
    sprawdz(r.dwa === 'red,red', 'dwa skrzyżowania = dwa ostrzeżenia: ' + r.dwa);
    sprawdz(r.zgodnie === 'red,cam70', 'zgodny kierunek ostrzega: ' + r.zgodnie);
    sprawdz(r.przeciw === '', 'przeciwny i poprzeczny kierunek pominięty: ' + r.przeciw);
    sprawdz(r.para === 'cam50', 'dwa urządzenia obok siebie = jeden fotoradar z limitem: ' + r.para);
    sprawdz(r.osm && r.osm[2] === 50 && Math.abs(r.osm[3] - 90) < 2, 'kierunek z relacji OSM: ' + JSON.stringify(r.osm));
  },
  async 'dziennik bez treści komunikatów głosowych'({page, url}) {
    await otworz(page, url, () => localStorage.getItem('omm-diag-v') || localStorage.setItem('omm-diag', JSON.stringify([{t: 1, k: 'glos', m: 'Skręć w Zmyśloną'}, {t: 2, k: 'mapa', m: 'zostaje'}])));
    const r = await page.evaluate(() => ({g: glosKind('Za 300 metrów skręć w lewo w Zmyśloną'), n: glosKind('Za 300 metrów na rondzie drugi zjazd, kierunek Zmyślone'), rap: diagReport()}));
    sprawdz(/^w lewo/.test(r.g) && /^rondo/.test(r.n) && !/Zmyśl/.test(r.g + r.n), 'rodzaj komunikatu: ' + r.g + ' / ' + r.n);
    sprawdz(!/Zmyślon/.test(r.rap) && /zostaje/.test(r.rap), 'stare wpisy z ulicami usunięte, reszta zostaje');
  },
  async 'Szukaj: nieznany tekst daje wiersz „Szukaj adresu”, bez samoczynnego zapytania'({page, url}) {
    let zap = 0;
    page.on('request', q => /nominatim/.test(q.url()) && zap++);
    await otworz(page, url);
    await page.evaluate(() => searchDlg());
    await page.fill('.srchdlg input', 'Zmyślona 7');
    await czekaj(400);
    const t = await page.evaluate(() => document.querySelector('.srchdlg .abody').textContent);
    sprawdz(/Szukaj adresu: „Zmyślona 7”/.test(t) && !/Brak wyników/.test(t), 'wiersz adresu: ' + t);
    sprawdz(zap === 0, 'przy pisaniu nic nie idzie do internetu');
    await page.click('.srchdlg .trow');
    await czekaj(500);
    sprawdz(zap === 1, 'dotknięcie wysyła jedno zapytanie: ' + zap);
  },
  async 'pomiar powierzchni: „Gotowe” i „Zapisz na mapie”'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {ile: P.items.length};
      mode = 'marea';
      ui();
      o.et = $('done').dataset.l;
      cur = [[50, 19], [50, 19.001], [50.001, 19.001]];
      preview();
      $('done').click();
      await w(400);
      o.po = P.items.length;
      [...document.querySelectorAll('.mrb button')].find(b => /Zapisz na mapie/.test(b.textContent)).click();
      await w(300);
      const it = P.items[P.items.length - 1];
      o.kon = P.items.length;
      o.it = it && [it.t, it.nm, it.p.length];
      mode = 'poly';
      ui();
      o.et2 = $('done').dataset.l;
      return o;
    });
    sprawdz(r.et === 'Gotowe' && r.et2 === 'Zapisz', 'podpis przycisku: ' + r.et + ' / ' + r.et2);
    sprawdz(r.po === r.ile && r.kon === r.ile + 1, 'zapis dopiero po „Zapisz na mapie”: ' + JSON.stringify(r));
    sprawdz(r.it[0] === 'poly' && /ha|m²/.test(r.it[1]) && r.it[2] === 3, 'zapisany obiekt: ' + JSON.stringify(r.it));
  },
  async 'nowy punkt: własna nazwa zastępuje podpowiedziany adres'({page, url}) {
    await otworz(page, url);
    await page.evaluate(() => void newPointDlg([50, 19], 'Zmyślona 7, Miasto'));
    await czekaj(400);
    await page.keyboard.type('Grzyby');
    sprawdz((await page.inputValue('.npt input')) === 'Grzyby', 'nazwa: ' + (await page.inputValue('.npt input')));
  },
  async 'trasa i trening bez zasłaniających podpowiedzi; karty startowe nad przyciskami'({page, url}) {
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({latitude: 50, longitude: 19, accuracy: 5});
    await otworz(page, url);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {};
      await trnStart();
      await w(2200);
      o.tip = !!document.querySelector('.tipb');
      startCards();
      await w(200);
      const b = document.querySelector('.scards').getBoundingClientRect(),
        g = [...document.querySelectorAll('#sklchips .sklchip')].map(e => e.getBoundingClientRect()).filter(q => q.width && q.top > 300);
      o.karta = [Math.round(b.left), Math.round(b.right), Math.round(b.bottom), innerWidth];
      o.nad = b.left >= 8 && b.right <= innerWidth - 8 && g.length > 0 && g.every(q => q.top >= b.bottom);
      return o;
    });
    sprawdz(!r.tip, 'podpowiedź nagrywania w treningu');
    sprawdz(r.nad, 'karta startowa zasłania przyciski albo wychodzi poza ekran: ' + JSON.stringify(r));
    const s = fs.readFileSync(path.join(ROOT, 'app/omm.html'), 'utf8');
    sprawdz((s.match(/planHint\(true\)/g) || []).length === 1, 'instrukcja planera tylko z menu ⋮');
  }
};
