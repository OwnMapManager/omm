// v158 (pkt 564): Szukaj – podpowiedzi z historii przy pisaniu (tylko miejsca wybrane wcześniej, z wpisanym tekstem)
import {sprawdz} from '../srodowisko.mjs';

const czekaj = ms => new Promise(r => setTimeout(r, ms));
export const testy = {
  async 'podpowiedzi z historii – bez polskich znaków, z wpisanego wcześniej tekstu'({page, url}) {
    await page.addInitScript(() => localStorage.setItem('omm-tut', 'karty'));
    await page.goto(url);
    await czekaj(2500);
    const r = await page.evaluate(async () => {
      localStorage.removeItem('omm-szukaj-ostatnie');
      srchAdd([51.77, 19.46], 'Piotrkowska 100', 'Łódź, Śródmieście', 'piotrkowska 100 lodz');
      srchAdd([50.5, 18.5], 'Zmyślonka', 'gmina Przykładowa', 'dzialka');
      for (let k = 0; k < 40; k++) srchAdd([50 + k * 0.01, 19], 'Miejsce ' + k, '');
      const a = srchHistMatch('łódź piotr').map(x => x.nm),
        b = srchHistMatch('dzia').map(x => x.nm),
        c = srchHistMatch('xyz').length,
        n = srchHist().length;
      // w oknie Szukaj – wiersz 🕘 na górze przy pisaniu
      searchDlg();
      const inp = document.querySelector('.srchdlg input');
      inp.value = 'zmys';
      inp.dispatchEvent(new Event('input', {bubbles: true}));
      await new Promise(r => setTimeout(r, 300));
      const first = document.querySelector('.srchdlg .trow');
      return {a, b, c, n, row: first ? first.textContent : ''};
    });
    sprawdz(r.a[0] === 'Piotrkowska 100', `„łódź piotr” → Piotrkowska: ${JSON.stringify(r)}`);
    sprawdz(r.b[0] === 'Zmyślonka', `wpisany wcześniej tekst „dzialka”: ${JSON.stringify(r)}`);
    sprawdz(r.c === 0, 'nic nie pasuje – brak podpowiedzi');
    sprawdz(r.n === 42, `historia pamięta więcej niż 30 (${r.n})`);
    sprawdz(/🕘/.test(r.row) && /Zmyślonka/.test(r.row), `podpowiedź na górze listy: ${r.row}`);
  }
};
