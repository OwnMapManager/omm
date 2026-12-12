// v154 (pkt 549): NAWIGACJA ZATWIERDZONA przez Pawła 10.12.2026 (docs/ZATWIERDZONE.md › Nawigacja) – te testy pilnują,
// żeby nic jej nie zmieniło bez jego zgody. Uzupełniają 04-nawigacja (start/koniec, kamera, kompas w „Moja pozycja”).
import {sprawdz, zrzut} from '../srodowisko.mjs';

const czekaj = ms => new Promise(r => setTimeout(r, ms));
// trasa: 15 odcinków na wschód, potem w lewo (na północ) – jak w Łodzi, bez sieci
const TRASA = () => {
  const P = [];
  for (let k = 0; k <= 20; k++) P.push([50.06, 19.93 + k * 0.0007]);
  for (let k = 1; k <= 20; k++) P.push([50.06 + k * 0.00045, 19.944]);
  return P;
};
async function start(page, url, opt = {}) {
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({latitude: 50.06, longitude: 19.93, accuracy: 4});
  await page.addInitScript(() => {
    localStorage.setItem('omm-tut', 'karty');
    // stały czas (godzina przyjazdu na zrzucie) – zegar przesuwany przez __off
    const T0 = Date.UTC(2026, 11, 10, 10, 0, 0);
    const n0 = Date.now();
    const pn = Date.now.bind(Date);
    window.__off = 0;
    Date.now = () => T0 + (pn() - n0) + window.__off;
  });
  await page.goto(url);
  await czekaj(2500);
  return page.evaluate(
    async ({P, rec}) => {
      window.__said = [];
      const os = window.say;
      window.say = (t, ...a) => (window.__said.push(String(t)), os && os(t, ...a));
      if (rec) await recStart();
      navStart(P[P.length - 1], 'Cel', P, {prof: 'foot'});
      window.__step = async (lat, lon, hd, spd = 1.5) => {
        window.__off += 1000;
        navPos({latitude: lat, longitude: lon, accuracy: 4, speed: spd, heading: hd});
        await new Promise(r => setTimeout(r, 30));
      };
      for (let k = 0; k < 16; k++) await window.__step(50.06, 19.93 + k * 0.0007, 90);
      return !!NAV;
    },
    {P: TRASA(), rec: !!opt.rec}
  );
}

export const testy = {
  async 'karta nawigacji L – strzałka, odległość, km · min, przyjazd'({page, url, wyniki}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(() => {
      const c = document.querySelector('.navcard'),
        q = s => c && c.querySelector(s),
        vis = e => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0,
        kr = getComputedStyle(document.documentElement).getPropertyValue('--krec').trim(),
        nx = q('.ncr2 .nx'),
        cr = c && c.getBoundingClientRect(),
        a = q('.ncr1 .navtop'),
        ar = a && a.getBoundingClientRect(),
        e = q('.neta'),
        er = e && e.getBoundingClientRect();
      return {
        jest: !!c,
        gora: cr && cr.top < 120 && cr.width > 300,
        ksztaltL: /^path\(/.test((q('.ncgl') || {}).style?.clipPath || ''),
        obrys: !!q(':scope > svg path'),
        strzalka: vis(q('.ncr1 .navtop .narr svg')) || vis(q('.ncr1 .navtop .nmv svg')),
        odl: (q('.nbig') || {}).textContent || '',
        nstUkryte: !vis(q('.nst')),
        kmMin: (q('.nets') || {}).textContent || '',
        flaga: !!q('.netw svg'),
        przyjazd: (q('.netv') || {}).textContent || '',
        etaObok: ar && er && er.top < ar.bottom + 40,
        przyciski: ['.nbri', '.nch', '.mutb', '.nx'].every(s => !!q('.ncr2 ' + s)),
        xKolor: nx ? getComputedStyle(nx).color : '',
        krec: kr
      };
    });
    sprawdz(r.jest && r.gora, 'brak karty nawigacji u góry ekranu');
    sprawdz(r.ksztaltL, 'karta nie ma kształtu L (clip-path tła)');
    sprawdz(r.obrys, 'karta bez rysowanego obrysu');
    sprawdz(r.strzalka, 'brak strzałki manewru');
    sprawdz(/^\d+([,.]\d+)? (m|km)$/.test(r.odl), `odległość do manewru: „${r.odl}”`);
    sprawdz(r.nstUkryte, 'pod strzałką znowu jest tekst manewru (miał zniknąć w v152)');
    sprawdz(/km · \d+ min/.test(r.kmMin), `wiersz „km · min”: „${r.kmMin}”`);
    sprawdz(r.flaga && /^\d{1,2}:\d{2}$/.test(r.przyjazd), `godzina przyjazdu z flagą: „${r.przyjazd}”`);
    sprawdz(r.etaObok, 'wiersz „km · min · przyjazd” nie stoi przy strzałce');
    sprawdz(r.przyciski, 'brak przycisków karty (jasność, zmiana celu, wyciszenie, ✕)');
    sprawdz(!!r.xKolor && !/rgb\(198, 40, 40\)/.test(r.xKolor), `✕ karty nie w stonowanej czerwieni: ${r.xKolor}`);
    // zrzut samej karty – kształt, strzałka, ikony, układ. Napisy (sprawdzone wyżej) na zrzucie przezroczyste: Chrome
    // w CI składa tekst o ułamek piksela inaczej niż na innych maszynach
    const box = await page.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = 'html.sk-krawedzie body .navcard .nbig, html.sk-krawedzie body .navcard .nets, html.sk-krawedzie body .navcard .netv { color: transparent !important; }';
      document.head.append(st);
      const c = document.querySelector('.navcard').getBoundingClientRect(),
        g = document.querySelector('.navcard .ncgl').getBoundingClientRect(),
        t = Math.min(c.top, g.top),
        b = Math.max(c.bottom, g.bottom);
      return {x: 0, y: Math.max(0, t - 4), width: innerWidth, height: b - t + 8};
    });
    await zrzut(page, 'nawigacja-karta', wyniki, box);
  },
  async 'zjazd z trasy – odległość też wstecz, ostrzeżenie w pasku karty, głos'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      for (let k = 0; k < 20; k++) await window.__step(50.06, 19.93 + 15 * 0.0007 + k * 0.00025, 90);
      const zakret = window.__said.slice();
      const n0 = window.__said.length;
      // 66 m w bok od miejsca, które już minąłeś
      for (let k = 0; k < 12; k++) await window.__step(50.0606, 19.93 + 15 * 0.0007, 0);
      const loc = NAV.loc;
      return {zakret, off: NAV.offW, warn: NAV.warnTx, nlw: !!loc && loc.classList.contains('nlw'), locTx: loc ? loc.textContent : '', glos: window.__said.slice(n0)};
    });
    sprawdz(r.zakret.some(t => /Skręć w lewo/.test(t)), `brak komunikatu przed zakrętem: ${JSON.stringify(r.zakret)}`);
    sprawdz(r.off > 50 && r.off < 95, `odległość od trasy liczona źle (ok. 66 m w bok): ${r.off}`);
    sprawdz(/⚠ \d+ m od (trasy|śladu)/.test(r.warn) && r.nlw && r.locTx === r.warn, `ostrzeżenie nie w pasku karty: ${r.warn} | ${r.locTx}`);
    sprawdz(r.glos.some(t => /Zejście/.test(t)), `brak komunikatu o zejściu: ${JSON.stringify(r.glos)}`);
  },
  async 'przygaszanie ekranu na prostej'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      // długa prosta na północ – żadnego manewru w pobliżu
      const P = [];
      for (let k = 0; k <= 60; k++) P.push([50.06 + k * 0.0005, 19.93]);
      navStart(P[60], 'Cel', P, {prof: 'foot'});
      NAV.bri = 'przyciemniaj';
      for (let k = 0; k < 25; k++) await window.__step(50.06 + k * 0.00002, 19.93, 0, 1.2), navDim();
      return {dim: !!document.getElementById('navdim')};
    });
    sprawdz(r.dim, 'ekran nawigacji nie przygasł na prostej po 15 s');
  },
  async 'budzenie przed manewrem – rowerem krótko, do wyboru w „Rozjaśniaj ekran”'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(() => {
      NAV.spd = 5.5; // ok. 20 km/h rowerem
      const o = {};
      for (const m of ['auto', 'krotko', 'normalnie', 'wczesnie', '0']) {
        localStorage.setItem('omm-trn-wake-man', m);
        o[m] = Math.round(navLeadM());
      }
      localStorage.removeItem('omm-trn-wake-man');
      return o;
    });
    sprawdz(r.auto === 44 && r.krotko === 44, `rowerem „Samo”/„Krótko” powinno być ok. 8 s (44 m): ${JSON.stringify(r)}`);
    sprawdz(r.normalnie === 83 && r.wczesnie === 110 && r['0'] < 0, `pozostałe ustawienia: ${JSON.stringify(r)}`);
  },
  async 'budzenie na postoju i co dystans'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      const P = [];
      for (let k = 0; k <= 80; k++) P.push([50.06 + k * 0.0005, 19.93]);
      navStart(P[80], 'Cel', P, {prof: 'foot'});
      NAV.bri = 'przyciemniaj';
      let lat = 50.06;
      for (let k = 0; k < 20; k++) await window.__step((lat += 0.00002), 19.93, 0, 2.2), navDim();
      const przed = !!navDim.on;
      for (let k = 0; k < 6; k++) await window.__step(lat, 19.93, 0, 0), navDim();
      const postoj = !navDim.on;
      // ruszasz – po 5 s znów przygasa, a po 1 km sam się rozjaśnia
      for (let k = 0; k < 25; k++) await window.__step((lat += 0.00002), 19.93, 0, 2.2), navDim();
      const znowu = !!navDim.on;
      localStorage.setItem('omm-trn-wake-km', '1');
      let kmWake = false;
      for (let k = 0; k < 60 && !kmWake; k++) {
        await window.__step((lat += 0.00025), 19.93, 0, 2.2);
        navDim();
        kmWake = NAV.wkKm >= 1 && !navDim.on;
      }
      localStorage.removeItem('omm-trn-wake-km');
      return {przed, postoj, znowu, kmWake};
    });
    sprawdz(r.przed, 'ekran nie przygasł w jeździe');
    sprawdz(r.postoj, 'postój nie rozjaśnił ekranu');
    sprawdz(r.znowu, 'po ruszeniu ekran nie przygasł ponownie');
    sprawdz(r.kmWake, 'kolejny kilometr nie rozjaśnił ekranu');
  },
  async 'nakładki: tylko „Zanocuj w lesie” i ochrona przyrody, w Pracy wszystko'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      navStop(true);
      await new Promise(r => setTimeout(r, 100));
      const inne = Object.keys(OV).find(k => k !== 'zwl' && !/^g_/.test(k) && OV[k].l),
        gk = Object.keys(OV).find(k => /^g_/.test(k) && OV[k].l),
        ks = [inne, 'zwl', gk].filter(Boolean);
      ks.forEach(k => OV[k].l.addTo(map));
      const na = () => Object.fromEntries(ks.map(k => [k, map.hasLayer(OV[k].l)]));
      const o = {inne, gk};
      await recStart();
      await new Promise(r => setTimeout(r, 300));
      o.rec = na();
      recClear();
      await new Promise(r => setTimeout(r, 300));
      o.po = na();
      DB.mode = 'work';
      viewApply();
      await new Promise(r => setTimeout(r, 100));
      const P = [];
      for (let k = 0; k <= 20; k++) P.push([50.06, 19.93 + k * 0.0007]);
      navStart(P[20], 'Cel', P, {prof: 'foot'});
      await new Promise(r => setTimeout(r, 300));
      o.praca = na();
      o.wpraca = document.body.classList.contains('wpraca');
      return o;
    });
    sprawdz(r.inne && r.rec, `brak nakładek do sprawdzenia: ${JSON.stringify(r)}`);
    sprawdz(r.rec[r.inne] === false, `w nagrywaniu nakładka ${r.inne} została: ${JSON.stringify(r.rec)}`);
    sprawdz(r.rec.zwl === true && (!r.gk || r.rec[r.gk] === true), `„Zanocuj w lesie” / GDOŚ zniknęły: ${JSON.stringify(r.rec)}`);
    sprawdz(Object.values(r.po).every(Boolean), `po nagrywaniu nakładki nie wróciły: ${JSON.stringify(r.po)}`);
    sprawdz(r.wpraca && Object.values(r.praca).every(Boolean), `w trybie Praca coś zniknęło: ${JSON.stringify(r.praca)}`);
  },
  async 'nawigacja z nagrywaniem – ■ z pauzą i czasem'({page, url}) {
    sprawdz(await start(page, url, {rec: true}), 'nawigacja się nie włączyła');
    await czekaj(1500);
    const r = await page.evaluate(() => {
      const p = document.querySelector('#sklrl .sklrp');
      return {rec: !!REC, sq: !!document.querySelector('.sklchip.sklrec .skrdot.sq'), k: p && p.dataset.k, czas: !!document.querySelector('#sklrl .skrtm')};
    });
    sprawdz(r.rec, 'nagrywanie się nie włączyło');
    sprawdz(r.sq && r.k === 'pauset' && r.czas, `kropla nagrywania w nawigacji: ${JSON.stringify(r)}`);
  }
};
