// Start aplikacji: bez błędów JavaScript, także przy pierwszym uruchomieniu (karty startowe nad mapą) i z danymi.
import {sprawdz} from '../srodowisko.mjs';

const czekaj = ms => new Promise(r => setTimeout(r, ms));
export const testy = {
  async 'pierwsze uruchomienie – karty startowe'({page, url}) {
    await page.goto(url);
    await czekaj(3000);
    const r = await page.evaluate(() => ({v: typeof APP_VER === 'string' && APP_VER, karty: !!document.querySelector('.dbox.scards'), mapa: !!document.querySelector('.leaflet-container')}));
    sprawdz(r.v && /^v\d+\.\d\d$/.test(r.v), 'brak APP_VER');
    sprawdz(r.mapa, 'mapa się nie zbudowała');
    sprawdz(r.karty, 'przy pierwszym uruchomieniu nie ma kart startowych');
  },
  async 'kolejne uruchomienie – mapa i krople bez okien'({page, url}) {
    await page.addInitScript(() => localStorage.setItem('omm-tut', 'karty'));
    await page.goto(url);
    await czekaj(3000);
    const r = await page.evaluate(() => ({okna: document.querySelectorAll('.dback').length, krople: document.querySelectorAll('#sklchips .sklchip').length}));
    sprawdz(r.okna === 0, 'przy starcie otwarte okno (' + r.okna + ') – jednorazowych okien przy starcie nie robimy');
    sprawdz(r.krople >= 6, 'za mało kropli poleceń na mapie: ' + r.krople);
  },
  // v1.67 (616): jedna aplikacja w sklepie i na GitHubie – bez map Google, linków do wpłat i linku do APK; start także
  // z zapamiętaną mapą Google
  async 'zasady Google Play: bez map Google, wpłat i linku do APK'({page, url}) {
    await page.addInitScript(() => (localStorage.setItem('omm-tut', 'karty'), localStorage.setItem('mapa-base', 'Satelita – Google (nieoficjalnie)')));
    await page.goto(url);
    await czekaj(3000);
    const r = await page.evaluate(() => {
      const t = [ABOUT_INFO(), ABOUT_AUTHOR(), ABOUT_INFO_EN(), ABOUT_AUTHOR_EN()].join(' ');
      settingsDlg();
      return {goog: [...Object.keys(BASES), ...Object.keys(MAP_REG)].filter(k => /Google/.test(k)).length, baza: curKey, kawa: /buycoffee|Nr konta|github\.com\/OwnMapManager\/omm\/releases/i.test(t), nieof: /nieoficjalnie|unofficial/.test(t), sklep: !!APP_SKLEP === t.includes('Google Play</a>'), pryw: (t.match(/prywatnosc\.md/g) || []).length, wesprzyj: [...document.querySelectorAll('.sabr button')].some(b => /Wesprzyj/.test(b.textContent))};
    });
    sprawdz(r.goog === 0 && !/Google/.test(r.baza) && !r.kawa && !r.nieof && r.sklep && r.pryw === 2 && !r.wesprzyj, JSON.stringify(r));
  }
};
