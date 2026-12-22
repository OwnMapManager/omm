// v162 (pkt 583–586, 593, 594, 596): Ustawienia jako strony (O aplikacji na górze, szukanie, wartości), pomoc w tematach,
// podpisy przycisków, zakładki „Moje”, panel na żywo w nagrywaniu.
import {sprawdz} from '../srodowisko.mjs';

const czekaj = ms => new Promise(r => setTimeout(r, ms));
async function otworz(page, url, init) {
  await page.addInitScript(() => localStorage.setItem('omm-tut', 'karty'));
  if (init) await page.addInitScript(init);
  await page.goto(url);
  await czekaj(2500);
}
// wszystkie ustawienia, które były w v161 – żadne nie może zniknąć z okna
const KLUCZE = 'omm-podmenu omm-motyw omm-podzialka omm-skupienie omm-gps-dokl omm-start omm-mapa-noc omm-foto-zoom omm-alg-pytaj omm-rec-tryb omm-rec-ap omm-postoj-auto omm-trk-dopasuj omm-trk-dop-pieszo omm-rec-diag omm-trk-kolor omm-auto-wykr omm-auto-zapom omm-auto omm-park omm-nav-orient omm-nav-jasnosc omm-noc omm-nav-warianty omm-nav-sluch omm-nav-glos omm-nav-rozmowa omm-nav-foto omm-nav-podjazdy omm-nav-zoom omm-nav-po omm-alarm-r omm-ekran omm-trn-slad omm-trn-gdzie omm-trn-ekran omm-plec omm-sport-glos omm-kopia-przyp-dni omm-autokopia omm-autokopia-zmiany omm-folder-kopie omm-folder omm-folder-png omm-foto-kopia omm-foto-galeria omm-lock-d omm-zdj-net omm-lang omm-units omm-pow'.split(' ');
export const testy = {
  async 'O aplikacji na samej górze, kategorie z wartościami, żadna opcja nie zniknęła'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(async K => {
      const w = ms => new Promise(r => setTimeout(r, ms));
      settingsDlg();
      await w(300);
      const B = document.querySelector('.setdlg'),
        vis = e => !!e && e.offsetHeight > 0,
        b0 = [...B.querySelectorAll('.abody > *')].find(vis),
        L = [...B.querySelectorAll('.slnk[data-k]')].filter(vis);
      const o = {pierwszy: b0.className, x: vis(B.querySelector('.shx')), ile: L.length, bez: L.filter(e => !e.querySelector('small')).map(e => e.dataset.k), male: L.filter(e => e.offsetHeight < 44).length};
      // każda strona się otwiera, ma treść i wraca
      o.puste = [];
      for (const k of L.map(e => e.dataset.k)) {
        B.querySelector('.slnk[data-k="' + k + '"]').click();
        const pg = [...B.querySelectorAll('.spg')].find(vis);
        if (!pg || pg.offsetHeight < 50) o.puste.push(k);
        B.querySelector('.shb').click();
      }
      o.wrocil = vis(B.querySelector('.sabt'));
      // klucze: przełącznik (sprawdzony kliknięciem) albo grupa wyboru o tej nazwie
      const src = String(settingsDlg);
      o.brak = K.filter(k => !src.includes("'" + k + "'"));
      o.grup = B.querySelectorAll('.srow').length;
      return o;
    }, KLUCZE);
    sprawdz(r.pierwszy === 'sabt', 'pierwsza jest karta „O aplikacji”: ' + r.pierwszy);
    sprawdz(r.x && r.ile === 14 && !r.male, 'lista kategorii i ✕: ' + JSON.stringify(r));
    sprawdz(!r.bez.length && !r.puste.length && r.wrocil, 'kategorie bez wartości / puste strony: ' + JSON.stringify(r));
    sprawdz(!r.brak.length, 'zniknęły ustawienia: ' + r.brak.join(', '));
  },
  async 'wybór zapisuje się i widać go w wierszu; Wstecz wraca na listę, potem zamyka'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)),
        o = {};
      settingsDlg();
      document.querySelector('.slnk[data-k=nav]').click();
      const g = document.querySelector('input[name=omm-nav-zoom]').closest('.srow');
      g.querySelector('.srt').click();
      g.querySelectorAll('input')[2].click();
      await w(50);
      o.zapis = localStorage.getItem('omm-nav-zoom');
      o.wart = g.querySelector('.val').textContent;
      const back = document.querySelector('.dback');
      back.dispatchEvent(new MouseEvent('click', {bubbles: true}));
      o.lista = document.querySelector('.sabt').offsetHeight > 0;
      back.dispatchEvent(new MouseEvent('click', {bubbles: true}));
      o.zamk = !document.querySelector('.setdlg');
      trnSettings();
      o.tren = document.querySelector('.setdlg .shd .dt').textContent;
      return o;
    });
    sprawdz(r.zapis === 'dalej' && r.wart === 'Dalej', 'zapis i wartość: ' + JSON.stringify(r));
    sprawdz(r.lista && r.zamk, 'Wstecz: ' + JSON.stringify(r));
    sprawdz(r.tren === 'Trening', 'ustawienia z treningu otwierają stronę Trening: ' + r.tren);
  },
  async 'szukanie w ustawieniach i w pomocy – bez polskich znaków'({page, url}) {
    await otworz(page, url);
    await page.evaluate(() => settingsDlg());
    await page.click('.setdlg .ssq');
    await page.keyboard.type('fotoradary');
    await czekaj(200);
    const a = await page.evaluate(() => [...document.querySelectorAll('.srw')].map(e => e.textContent));
    sprawdz(a.length && /fotoradary/i.test(a[0]), 'wyniki: ' + JSON.stringify(a));
    await page.click('.srw label.chk input');
    sprawdz((await page.evaluate(() => localStorage.getItem('omm-nav-foto'))) === '0', 'przełącznik w wynikach zmienia ustawienie');
    await page.fill('.setdlg .ssq', 'haslo');
    await czekaj(200);
    sprawdz(await page.evaluate(() => [...document.querySelectorAll('.srw')].some(e => /hasłem/.test(e.textContent))), '„haslo” znajduje hasło');
    await page.evaluate(() => (document.querySelector('.dback').remove(), aboutDlg('start')));
    const t = await page.evaluate(() => document.querySelectorAll('.hlt').length);
    await page.fill('.abo .ssq', 'zielen');
    await czekaj(200);
    const p = await page.evaluate(() => [...document.querySelectorAll('.hli b')].map(e => e.textContent));
    sprawdz(t === 10 && p.includes('Przez zieleń'), 'pomoc: ' + t + ' tematów, ' + JSON.stringify(p));
    const dl = await page.evaluate(() => Math.max(...HELP_PL.flatMap(x => x[2].map(y => y[1].length))));
    sprawdz(dl < 450, 'najdłuższy punkt pomocy: ' + dl);
  },
  async 'podpisy przycisków tylko na początku albo na życzenie'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(() => {
      const n = () => (sklChips(), document.querySelectorAll('.skllb:not(.skllm)').length),
        u = useAll(),
        o = {start: n()};
      localStorage.setItem('omm-uzycie', JSON.stringify({...u, dni: 10}));
      o.potem = n();
      localStorage.setItem('omm-podpisy', 'tak');
      o.zawsze = n();
      localStorage.setItem('omm-podpisy', 'nie');
      o.nigdy = n();
      return o;
    });
    sprawdz(r.start >= 8 && r.potem === 0 && r.zawsze >= 8 && r.nigdy === 0, 'podpisy: ' + JSON.stringify(r));
  },
  async '„Moje”: nazwy zakładek i pola co najmniej 34 × 44'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(async () => {
      menuOpen('moje');
      await new Promise(r => setTimeout(r, 300));
      const S = $('sheet').getBoundingClientRect(),
        z = [...document.querySelectorAll('#ktabs button')].map(b => [b.querySelector('span').offsetWidth > 20, b.getBoundingClientRect().right <= S.right + 1]),
        m = [...document.querySelectorAll('#list .lr .actb, #list .lr .eye, #list .lr .more')].map(b => b.getBoundingClientRect()).filter(b => b.width);
      return {z, n: m.length, male: m.filter(b => b.width < 34 || b.height < 44).length, x: getComputedStyle($('closes')).color, krec: getComputedStyle(document.documentElement).getPropertyValue('--krec').trim()};
    });
    sprawdz(r.z.every(([a, b]) => a && b), 'zakładki z nazwą, w szerokości panelu: ' + JSON.stringify(r));
    sprawdz(r.n >= 3 && !r.male, 'za małe pola: ' + JSON.stringify(r));
  },
  async 'nagrywanie: dotknięcie wiersza z czasem otwiera panel na żywo'({page, url}) {
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({latitude: 50, longitude: 19, accuracy: 5});
    await otworz(page, url);
    await page.evaluate(() => recStart());
    await czekaj(1200);
    await page.click('#skrl');
    await czekaj(300);
    const r = await page.evaluate(() => {
      const p = $('recpan').getBoundingClientRect(),
        w = $('skrect').getBoundingClientRect(),
        k = document.querySelector('.sklchip[data-id=poz]').getBoundingClientRect();
      return {h: p.height, pod: p.top >= w.bottom - 4, obok: p.right <= k.left + 1, t: $('recpan').textContent};
    });
    sprawdz(r.h > 120 && r.pod && r.obok && /Przypomnij o powrocie/.test(r.t), 'panel: ' + JSON.stringify(r));
    await page.click('#skrl');
    await czekaj(200);
    sprawdz(await page.evaluate(() => !$('recpan').offsetHeight), 'drugie dotknięcie zamyka');
  },
  async 'pierwsza trasa: daleko – Auto, blisko – Pieszo, wybór użytkownika zostaje'({page, url}) {
    await otworz(page, url);
    const r = await page.evaluate(() => {
      const t = (b, set) => {
        if (set) localStorage.setItem('omm-trasa-drogi', set);
        routeScreen(b, 'Cel', {from: {ll: [50, 19], nm: 'A'}});
        return PLN.pr;
      };
      return [t([50.1, 19]), t([50.01, 19]), t([50.1, 19], 'rower')];
    });
    sprawdz(r[0] === 'auto' && r[1] !== 'auto' && r[2] === 'rower', JSON.stringify(r));
  }
};
