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
      // v157 (pkt 561): bez wyboru w oknie – w nawigacji ani postój, ani kilometr nie budzą
      let lat = 50.06;
      for (let k = 0; k < 20; k++) await window.__step((lat += 0.00002), 19.93, 0, 2.2), navDim();
      for (let k = 0; k < 6; k++) await window.__step(lat, 19.93, 0, 0), navDim();
      const bezWyboruPostoj = !!navDim.on;
      let bezWyboruKm = true;
      for (let k = 0; k < 50; k++) {
        await window.__step((lat += 0.00025), 19.93, 0, 2.2);
        navDim();
        if (!navDim.on) bezWyboruKm = false;
      }
      localStorage.setItem('omm-trn-wake-stop', '1');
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
      localStorage.removeItem('omm-trn-wake-stop');
      return {przed, postoj, znowu, kmWake, bezWyboruPostoj, bezWyboruKm};
    });
    sprawdz(r.bezWyboruPostoj && r.bezWyboruKm, `bez wyboru w oknie nawigacja nie powinna budzić na postoju ani co km: ${JSON.stringify(r)}`);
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
  async 'Objazd – jedno dotknięcie omija 1 km, kolejne 2 i 4 km, cofnięcie'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      // długa trasa na wschód; serwer tras udawany – zwraca prostą trasę i zapamiętuje, co miał omijać
      const P = [];
      for (let k = 0; k <= 120; k++) P.push([50.06, 19.93 + k * 0.0007]);
      navStart(P[120], 'Cel', P, {prof: 'auto'});
      for (let k = 0; k < 4; k++) await window.__step(50.06, 19.93 + k * 0.0007, 90, 8);
      const calls = [];
      window.routeAB = async (pts, opt) => (calls.push({av: (opt.avoid || []).map(sg => Math.round(dist(sg))), head: opt.head}), {p: [pts[0], [50.065, 19.95], pts[pts.length - 1]], man: [], len: 9000, time: 600, src: 'test'});
      const wait = async () => {
        for (let t = 0; t < 40 && (NAV.detNew || NAV.rr); t++) await new Promise(r => setTimeout(r, 100));
        await new Promise(r => setTimeout(r, 150));
      };
      navDetour();
      await wait();
      const a1 = calls.slice(-1)[0],
        on1 = document.querySelector('.navcard .ndet').classList.contains('on');
      navDetour();
      await wait();
      const a2 = calls.slice(-1)[0];
      navDetour();
      await wait();
      const a3 = calls.slice(-1)[0];
      NAV.detT = 0; // po 8 s dotknięcie pyta o cofnięcie
      navDetour();
      const ask = !!NAV.ask && /Cofnąć objazd/.test(NAV.ask.textContent);
      NAV.ask.querySelector('button').click();
      await wait();
      return {a1, a2, a3, on1, ask, after: (NAV.avoid || []).length, offBtn: !document.querySelector('.navcard .ndet').classList.contains('on'), line: !!NAV.detL};
    });
    sprawdz(r.on1 && r.a1 && r.a1.av.length === 1 && Math.abs(r.a1.av[0] - 940) < 60, `1. dotknięcie – ok. 1 km (od 60 m przed Tobą): ${JSON.stringify(r.a1)}`);
    sprawdz(r.a1.head == null, 'objazd nie może wymuszać kierunku jazdy (musi dać się zawrócić)');
    sprawdz(r.a2.av.length === 1 && Math.abs(r.a2.av[0] - 1940) < 60, `2. dotknięcie – 2 km: ${JSON.stringify(r.a2)}`);
    sprawdz(r.a3.av.length === 1 && Math.abs(r.a3.av[0] - 3940) < 60, `3. dotknięcie – 4 km: ${JSON.stringify(r.a3)}`);
    sprawdz(r.ask && r.after === 0 && r.offBtn && !r.line, `cofnięcie objazdu: ${JSON.stringify(r)}`);
  },
  // v158 (pkt 566): serwer oddał trasę i tak przez omijany odcinek (np. zapas bez wykluczeń) – ponowienia z przycinaniem
  // od początku i od końca, potem „Nie znalazłem objazdu”, czerwona linia znika, trasa zostaje dawna
  async 'Objazd – trasa przez omijany odcinek to brak objazdu, nie sukces'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      const P = [];
      for (let k = 0; k <= 120; k++) P.push([50.06, 19.93 + k * 0.0007]);
      navStart(P[120], 'Cel', P, {prof: 'auto'});
      for (let k = 0; k < 4; k++) await window.__step(50.06, 19.93 + k * 0.0007, 90, 8);
      let n = 0;
      window.routeAB = async (pts, opt) => (n++, {p: P.slice(3), man: [], len: 9000, time: 600, src: 'test'});
      window.__said.length = 0;
      const p0 = NAV.path.length;
      navDetour();
      for (let t = 0; t < 60 && (NAV.detNew || NAV.rr || (NAV.avoid || []).length); t++) await new Promise(r => setTimeout(r, 100));
      return {n, said: window.__said.join(' | '), av: (NAV.avoid || []).length, line: !!NAV.detL, same: NAV.path.length === p0};
    });
    sprawdz(r.n >= 3, `ponowienia z przyciętym odcinkiem: ${JSON.stringify(r)}`);
    sprawdz(/Nie znalazłem objazdu/.test(r.said) && r.av === 0 && !r.line && r.same, `brak objazdu – komunikat, bez czerwonej linii, dawna trasa: ${JSON.stringify(r)}`);
  },
  // v158 (pkt 563): krótkie komunikaty – rondo z numerem drogi i kierunkiem, skręt numerem albo nazwą; „Pełne” jak dawniej
  async 'krótkie komunikaty głosowe – rondo, skręt, pełne na życzenie'({page, url}) {
    await page.goto(url);
    await czekaj(2000);
    const r = await page.evaluate(() => {
      const mk = () => [
        {typ: 26, rx: 2, pre: 'Wjedź na: Rondo X i skorzystaj z drugiego zjazdu w stronę Aleksandrowska, 475.', nm: ['Rondo X'], tw: [], br: []},
        {typ: 27, rx: 0, pre: 'Zjedź z ronda na: Aleksandrowska, 475.', nm: ['Aleksandrowska', '475'], tw: ['Wrocław', 'A1'], br: []},
        {typ: 10, rx: 0, pre: 'Skręć w prawo w Aleja Włókniarzy, 488.', nm: ['Aleja Włókniarzy', '488'], tw: [], br: []},
        {typ: 15, rx: 0, pre: 'Skręć w lewo w Piotrkowska.', nm: ['Piotrkowska'], tw: [], br: []}
      ];
      const a = mk();
      localStorage.removeItem('omm-nav-glos');
      navShortMan(a);
      const b = mk();
      localStorage.setItem('omm-nav-glos', 'pelne');
      navShortMan(b);
      localStorage.removeItem('omm-nav-glos');
      return {k: a.map(m => navZa('300 metrów', m)), p: navZa('300 metrów', b[0])};
    });
    sprawdz(r.k[0] === 'Za 300 metrów na rondzie drugi zjazd, droga numer czterysta siedemdziesiąt pięć, kierunek Wrocław.', `rondo: ${r.k[0]}`);
    sprawdz(r.k[2] === 'Za 300 metrów skręć w prawo w drogę numer czterysta osiemdziesiąt osiem.', `skręt w drogę z numerem: ${r.k[2]}`);
    sprawdz(r.k[3] === 'Za 300 metrów skręć w lewo w Piotrkowską.', `skręt w ulicę bez numeru: ${r.k[3]}`);
    sprawdz(/^Za 300 metrów\. Wjedź na: Rondo X/.test(r.p), `pełne komunikaty bez zmian: ${r.p}`);
  },
  // v158 (pkt 565): rozmowa telefoniczna – głos milknie, po rozmowie powtórzenie manewru
  async 'rozmowa telefoniczna – cisza i powtórzenie po rozmowie'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      let mode = 2;
      const spoken = [];
      // tryb dźwięku Androida udawany (2 – rozmowa, 0 – zwykły); inCall czyta go z OmmSys.audioState
      window.inCall = async () => mode !== 0;
      window.ttsP = () => ({speak: async o => spoken.push(o.text), stop: () => {}});
      NAV.nx = {i: 30, typ: 10, pre: 'Skręć w prawo.', sh: 1};
      NAV.dm = 400;
      say('Za 500 metrów skręć w prawo.', true);
      await new Promise(r => setTimeout(r, 400));
      const during = spoken.length;
      mode = 0;
      await new Promise(r => setTimeout(r, 3600));
      return {during, after: spoken.slice()};
    });
    sprawdz(r.during === 0, `w trakcie rozmowy bez głosu: ${JSON.stringify(r)}`);
    sprawdz(r.after.length === 1 && /skręć w prawo/.test(r.after[0]), `po rozmowie jedno powtórzenie: ${JSON.stringify(r)}`);
  },
  async 'fotoradar i odcinkowy pomiar – głos, napis, średnia (dane udawane)'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      const P = [];
      for (let k = 0; k <= 200; k++) P.push([50.06, 19.93 + k * 0.0007]); // ok. 10 km na wschód
      const at = k => [50.06, 19.93 + k * 0.0007];
      // Overpass udawany: fotoradar 70 przy ~2 km, odcinkowy 90 od ~5 do ~7 km
      window.ovpJson = async () => ({
        elements: [
          {type: 'node', id: 1, lat: at(40)[0] + 0.0001, lon: at(40)[1], tags: {highway: 'speed_camera', maxspeed: '70'}},
          {type: 'node', id: 2, lat: at(100)[0], lon: at(100)[1], tags: {highway: 'speed_camera'}},
          {type: 'node', id: 3, lat: at(140)[0], lon: at(140)[1], tags: {highway: 'speed_camera'}},
          {type: 'relation', id: 9, tags: {type: 'enforcement', enforcement: 'average_speed', maxspeed: '90'}, members: [{type: 'node', ref: 2, role: 'from'}, {type: 'node', ref: 3, role: 'to'}, {type: 'node', ref: 2, role: 'device'}, {type: 'node', ref: 3, role: 'device'}]}
        ]
      });
      navStart(P[200], 'Cel', P, {prof: 'auto'});
      await new Promise(r => setTimeout(r, 1700));
      const n = (NAV.cams || []).map(c => c.k + (c.v || '')).join(',');
      window.__said.length = 0;
      let txCam = '',
        txAvg = '';
      for (let k = 0; k <= 160; k += 2) {
        await window.__step(...at(k), 90, 25);
        if (k > 25 && k < 40 && !txCam) txCam = NAV.camTx || '';
        if (k > 110 && k < 130 && !txAvg) txAvg = NAV.camTx || '';
      }
      return {n, said: window.__said.slice(), txCam, txAvg};
    });
    sprawdz(r.n === 'cam70,avg90', `fotoradary na trasie: ${r.n}`);
    sprawdz(r.said.some(t => /^Fotoradar, ograniczenie do siedemdziesięciu/.test(t)), `brak głosu przed fotoradarem: ${JSON.stringify(r.said)}`);
    sprawdz(/^Fotoradar 70 · /.test(r.txCam), `napis w karcie przed fotoradarem: „${r.txCam}”`);
    sprawdz(r.said.some(t => /Początek odcinkowego/.test(t)) && r.said.some(t => /Koniec odcinkowego pomiaru\. Średnia \S+/.test(t)), `odcinkowy – głos: ${JSON.stringify(r.said)}`);
    sprawdz(/^Odcinkowy 90 · śr\. \d+ km\/h/.test(r.txAvg), `odcinkowy – średnia w karcie: „${r.txAvg}”`);
  },
  // v159 (pkt 569): baza fotoradarów w telefonie (bez Overpass) + wyraźny znak pod kartą, czerwony przy przekroczeniu
  async 'fotoradary z bazy w telefonie i znak pod kartą'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      const P = [];
      for (let k = 0; k <= 200; k++) P.push([50.06, 19.93 + k * 0.0007]);
      const at = k => [50.06, 19.93 + k * 0.0007];
      let ovp = 0;
      window.ovpJson = async () => (ovp++, {elements: []});
      localStorage.setItem('fotoradary-pl', JSON.stringify({v: 1, t: '2026-12-20', got: Date.now(), cam: [[at(40)[0] + 0.0002, at(40)[1], 50], [51, 21, 70]], avg: [[...at(100), ...at(140), 90]]}));
      CAMDB = null;
      navStart(P[200], 'Cel', P, {prof: 'auto'});
      await new Promise(r => setTimeout(r, 1700));
      const n = (NAV.cams || []).map(c => c.k + (c.v || '')).join(',');
      let badge = '',
        hot = false;
      for (let k = 0; k <= 36; k += 2) {
        await window.__step(...at(k), 90, 25); // 25 m/s = 90 km/h przy limicie 50
        const el = document.querySelector('.navcard .ncam.on');
        if (el && !badge) (badge = el.textContent), (hot = el.classList.contains('hot'));
      }
      localStorage.removeItem('fotoradary-pl');
      CAMDB = null;
      return {n, ovp, badge, hot};
    });
    sprawdz(r.n === 'cam50,avg90' && r.ovp === 0, `fotoradary z bazy w telefonie, bez Overpass: ${JSON.stringify(r)}`);
    sprawdz(/50/.test(r.badge) && /Fotoradar/i.test(r.badge) && r.hot, `znak pod kartą, czerwony przy 90 km/h na 50: ${JSON.stringify(r)}`);
  },
  // v160 (pkt 571–574): kamera na czerwone światło z bazy, plakietka z prędkością (zielona w normie), ekran jasny do
  // minięcia; liczby słownie w głosie
  async 'kamera na czerwone, plakietka z prędkością, ekran jasny do minięcia'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      const P = [];
      for (let k = 0; k <= 200; k++) P.push([50.06, 19.93 + k * 0.0007]);
      const at = k => [50.06, 19.93 + k * 0.0007];
      window.ovpJson = async () => ({elements: []});
      localStorage.setItem('fotoradary-pl', JSON.stringify({v: 1, t: '2026-12-20', got: Date.now(), cam: [[...at(60), 70]], avg: [], red: [[...at(20)]]}));
      CAMDB = null;
      navStart(P[200], 'Cel', P, {prof: 'auto'});
      await new Promise(r => setTimeout(r, 1700));
      window.__said.length = 0;
      let red = '',
        ok = '',
        hold = false;
      for (let k = 0; k <= 56; k += 2) {
        await window.__step(...at(k), 90, 15); // 54 km/h
        const el = document.querySelector('.navcard .ncam.on');
        if (el && /Kamera/i.test(el.textContent) && !red) (red = el.textContent), (hold = !!NAV.camHold);
        if (el && /70/.test(el.textContent) && el.classList.contains('ok') && !ok) ok = el.textContent;
      }
      localStorage.removeItem('fotoradary-pl');
      CAMDB = null;
      return {red, ok, hold, said: window.__said.join(' | '), n: (NAV.cams || []).map(c => c.k).join(',')};
    });
    sprawdz(/czerwone/i.test(r.said) && r.red && r.hold, `kamera na czerwone – głos, plakietka, ekran jasny: ${JSON.stringify(r)}`);
    sprawdz(/54/.test(r.ok), `zielona plakietka z prędkością 54 przy limicie 70: ${JSON.stringify(r)}`);
    sprawdz(/ograniczenie do siedemdziesięciu/.test(r.said), `limit słownie: ${r.said}`);
    const w = await page.evaluate(() => [plWords(488), plWords(50, true), plWords(120, true), refSay('S14'), plWords(95)]);
    sprawdz(w.join('|') === 'czterysta osiemdziesiąt osiem|pięćdziesięciu|stu dwudziestu|S czternaście|dziewięćdziesiąt pięć', `liczebniki: ${w.join('|')}`);
  },
  // v165 (pkt 609): średnia ponad limit w odcinkowym – raz głos i jasny ekran, powtórka po zejściu do limitu
  async 'odcinkowy: ostrzeżenie o za wysokiej średniej'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      const P = [];
      for (let k = 0; k <= 200; k++) P.push([50.06, 19.93 + k * 0.0007]);
      navStart(P[200], 'Cel', P, {prof: 'auto'});
      await new Promise(r => setTimeout(r, 1700));
      const A = {k: 'avg', i: 0, e: 190, v: 90},
        n = () => window.__said.filter(t => /Średnia za wysoka/.test(t)).length,
        o = {},
        tick = kmh => {
          // 60 s w odcinku z podaną średnią
          NAV.cams = [A];
          NAV.j = 100;
          A.j0 = 0;
          A.t0 = Date.now() - ((NAV.suf[0] - NAV.suf[100]) / (kmh / 3.6)) * 1000;
          navCamTick();
          return n();
        };
      A.saidIn = 1;
      NAV.bri = 'przyciemniaj';
      NAV.wakeT = 0;
      window.__said.length = 0;
      o.a = tick(88);
      o.w0 = NAV.wakeT;
      o.b = tick(96);
      o.w1 = NAV.wakeT > Date.now() + 10000;
      o.c = tick(97);
      o.d = tick(85);
      o.e = tick(99);
      o.t = window.__said.join(' | ');
      o.pl = NAV.camEl.innerText.replace(/\s+/g, ' ');
      return o;
    });
    sprawdz([r.a, r.b, r.c, r.d, r.e].join() === '0,1,1,1,2' && !r.w0 && r.w1 && /dziewięćdziesiąt sześć/.test(r.t), JSON.stringify(r));
    sprawdz(/śr\. 99 koniec za \d+ m$/i.test(r.pl), `do końca odcinkowego (pkt 613): ${r.pl}`);
  },
  // v166 (pkt 612, wybór A2): tablica z numerem drogi, kierunkiem i pasami; miasto to, które powtarza się dalej na trasie
  // v1.67 (pkt 615, wybór A1): cel pod kartą przez całą jazdę, znika tylko pod tablicą
  async 'tablica przed zjazdem: droga, kierunek, pasy, znika po minięciu; cel obok strzałki'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      const P = [];
      for (let k = 0; k <= 200; k++) P.push([50.06, 19.93 + k * 0.0007]);
      const L = [{directions: 2}, {directions: 2}, {directions: 32, active: 32}],
        M = [
          {typ: 26, rx: 3, i: 40, nm: [], tw: [], br: []},
          {typ: 27, i: 42, nm: [], tw: ['Gdańsk', 'Katowice'], br: ['A1', 'E75']},
          {typ: 20, i: 100, nm: [], tw: ['Bielsko-Biała', 'Katowice'], br: ['S1'], exn: ['36'], la: navLanes(L)},
          {typ: 24, i: 120, nm: [], tw: [], br: [], la: navLanes([{directions: 2, active: 2}, {directions: 32}])},
          {typ: 23, i: 140, nm: [], tw: ['Katowice'], br: []},
          {typ: 24, i: 160, nm: [], tw: [], br: []}
        ].map(m => ({txt: '', pre: '', ...m}));
      navSigns(M);
      const cel = () => { const e = document.querySelector('.navcard .ncel'); return !!e && !e.hidden && e.textContent; };
      navStart(P[200], 'Jaworzno, Paderewskiego', P, {prof: 'auto', man: M.map(m => ({...m, q: P[m.i]}))});
      await new Promise(r => setTimeout(r, 800));
      const el = () => document.querySelector('.navcard .nzn'),
        on = () => !!el() && el().classList.contains('on'),
        ix = NAV.man.map(m => Math.round(hav(NAV.path[m.i], P[0]) / 50)),
        o = {zn: M.map(m => (m.zn ? [m.zn.b, m.zn.c, m.zn.x, m.zn.l && m.zn.l.length].join('|') : '')), tw: M[2].tw[0], ix};
      const at = async k => { await window.__step(50.06, 19.93 + k * 0.0007, 90, 12); await window.__step(50.06, 19.93 + (k + 0.3) * 0.0007, 90, 12); };
      for (let k = 0; k <= 10; k++) await at(k);
      o.daleko = on();
      o.cel1 = cel();
      const c1 = document.querySelector('.navcard .ncel').getBoundingClientRect(),
        k1 = document.querySelector('.navcard').getBoundingClientRect(),
        t1 = document.querySelector('.navcard .navtop').getBoundingClientRect();
      o.celOk = c1.left >= t1.right && c1.top >= k1.bottom && c1.height < 28 && c1.right <= k1.right;
      for (let k = 11; k <= 30; k++) await at(k);
      o.blisko = on() && el().innerText.replace(/\s+/g, ' ');
      o.cel2 = cel();
      for (let k = 31; k <= 46; k++) await at(k);
      o.po = on();
      o.cel3 = cel();
      for (let k = 47; k <= 92; k++) await at(k);
      o.zjazd = el().innerText.replace(/\s+/g, ' ');
      o.pasy = [...el().querySelectorAll('svg')].map(x => (x.classList.contains('on') ? 1 : 0)).join('');
      await new Promise(r => setTimeout(r, 500));
      const z = el().getBoundingClientRect(),
        a = document.querySelector('.navcard .navtop').getBoundingClientRect();
      o.obok = z.left >= a.right && z.right <= innerWidth;
      const mid = [...document.querySelectorAll('.skd, .skb')].filter(e => e.offsetParent && e.getBoundingClientRect().left > innerWidth / 2);
      o.nachodzi = mid.some(e => { const q = e.getBoundingClientRect(); return q.top < z.bottom && q.bottom > z.top && q.right > z.left; });
      return o;
    });
    sprawdz(r.zn.join(';') === 'A1|Katowice||;;S1|Katowice|36|3;||' + '|2;|Katowice||;', `tablice: ${JSON.stringify(r)}`);
    sprawdz(r.cel1 === 'Jaworzno, Paderewskiego' && r.celOk && r.cel2 === false && r.cel3 === r.cel1, `cel pod kartą: ${JSON.stringify(r)}`);
    sprawdz(r.tw === 'Katowice', 'głos i tablica – ten sam kierunek');
    sprawdz(!r.daleko && /A1.*Katowice.*zjazd 3 z ronda/.test(r.blisko) && !r.po, `pokazuje się blisko, znika po rondzie: ${JSON.stringify(r)}`);
    sprawdz(/S1.*Katowice.*zjazd 36/.test(r.zjazd) && r.pasy === '001' && r.obok && !r.nachodzi, `zjazd z pasami: ${JSON.stringify(r)}`);
  },
  // v166 (pkt 610): jasność, kompas i wyciszenie z ostatniej nawigacji; „na 15 minut” nie zostaje
  async 'nawigacja pamięta jasność, kompas i wyciszenie'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async P => {
      const o = {},
        go = () => navStart(P[P.length - 1], 'Cel', P, {prof: 'auto'});
      NAV.bri = 'jasny';
      navBriCycle();
      navOrientToggle();
      o.or = NAV.orient;
      document.querySelector('.navcard .mutb').click();
      o.m1 = muted();
      navStop();
      o.poNaw = muted();
      go();
      o.bri = NAV.bri;
      o.or2 = NAV.orient;
      o.m2 = muted();
      document.querySelector('.navcard .mutb').click();
      navStop();
      go();
      o.m3 = muted();
      muteSet(true, 15 * 60000);
      navStop();
      MUTE.on = false;
      go();
      o.m4 = muted();
      o.trn = localStorage.getItem('omm-trn-cisza');
      return o;
    }, TRASA());
    sprawdz(r.m1 && !r.poNaw && r.m2 && !r.m3 && !r.m4 && r.trn === null, `wyciszenie: ${JSON.stringify(r)}`);
    sprawdz(r.bri === 'telefon' && r.or === r.or2, `jasność i kompas: ${JSON.stringify(r)}`);
  },
  // v166 (pkt 611): „Bez płatnych” – zakaz w zapytaniu, zapas z jak najmniejszą liczbą płatnych, dorysowanie śladu bez zmian
  async 'bez płatnych: zapytania, zapas i ostrzeżenie'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      const Q = [];
      let tryb = 'ok';
      const enc = pts => { let la = 0, lo = 0, s = ''; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; let t = ''; while (v >= 32) (t += String.fromCharCode((32 | (v & 31)) + 63)), (v >>= 5); return t + String.fromCharCode(v + 63); }; pts.forEach(p => { const a = Math.round(p[0] * 1e6), b = Math.round(p[1] * 1e6); s += e(a - la) + e(b - lo); la = a; lo = b; }); return s; };
      rtFetch = async u => {
        if (!/valhalla/.test(u)) return {routes: [{distance: 100, duration: 10, geometry: {coordinates: [[19.93, 50.06], [19.94, 50.06]]}}]};
        const q = JSON.parse(decodeURIComponent(u.split('json=')[1])), a = q.costing_options[q.costing];
        Q.push([!!a.exclude_tolls, a.use_tolls, !!q.turn_lanes].join());
        if (tryb === 'padl') throw new Error('sieć');
        if (tryb === 'brak' && a.exclude_tolls) return {error_code: 442, error: 'No path could be found for input'};
        return {trip: {summary: {length: 1, time: 60}, legs: [{shape: enc([[50.06, 19.93], [50.06, 19.94]]), summary: {length: 1, time: 60, has_toll: !a.exclude_tolls}, maneuvers: []}]}};
      };
      const A = [[50.06, 19.93], [50.06, 19.94]], o = {},
        go = async (x = {}) => { Q.length = 0; const r = await routeAB(A, {prof: 'auto', noWalk: true, ...x}); return {q: Q.join(' '), toll: r && r.toll, f: r && r.tollF, x: r && r.tollX, src: r && r.src}; };
      o.bez = await go();
      localStorage.setItem('omm-bez-platnych', '1');
      o.on = await go();
      o.slad = await go({fee: 1});
      o.pieszo = await go({prof: 'piesze'});
      tryb = 'brak';
      o.brak = await go();
      tryb = 'padl';
      o.padl = await go();
      return o;
    });
    sprawdz(r.bez.q === 'false,,true' && r.bez.toll === 1, `bez przełącznika: ${JSON.stringify(r)}`);
    sprawdz(r.on.q === 'true,0,true' && !r.on.toll, `z przełącznikiem: ${JSON.stringify(r)}`);
    sprawdz(r.slad.q === 'false,,true' && /^false,,false/.test(r.pieszo.q), `ślad i pieszo bez zakazu: ${JSON.stringify(r)}`);
    sprawdz(r.brak.q === 'true,0,true false,0,true' && r.brak.f === 1, `zapas z płatnym odcinkiem: ${JSON.stringify(r)}`);
    sprawdz(r.padl.src === 'osrm' && r.padl.x === 1, `zapasowy serwer – ostrzeżenie: ${JSON.stringify(r)}`);
  },
  // v160 (pkt 570): po nawigacji autem bez nagrywania – miejsce auta przy celu (nie w strefie dom/praca)
  async 'miejsce auta po nawigacji samochodem'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      const P = [];
      for (let k = 0; k <= 40; k++) P.push([50.06, 19.93 + k * 0.0007]);
      carSet(null);
      navStart(P[40], 'Sklep', P, {prof: 'auto'});
      await new Promise(r => setTimeout(r, 800));
      for (let k = 0; k <= 38; k += 2) await window.__step(50.06, 19.93 + k * 0.0007, 90, 12);
      for (let t = 0; t < 12; t++) await window.__step(50.06003, 19.93 + 38.5 * 0.0007, 90, 0);
      navStop();
      return {car: CAR && CAR.p};
    });
    sprawdz(r.car && Math.abs(r.car[0] - 50.06003) < 0.0002, `miejsce auta zapamiętane: ${JSON.stringify(r)}`);
  },
  // v1.72 (pkt 635, zgoda Pawła 26.12): pętla – start i meta w tym samym miejscu
  async 'pętla ruszająca ze startu: nie „Na miejscu” od razu, dojazd dopiero po całym kole'({page, url}) {
    sprawdz(await start(page, url), 'nawigacja się nie włączyła');
    const r = await page.evaluate(async () => {
      const P = [],
        n = 12;
      for (let k = 0; k <= n; k++) P.push([50.06, 19.93 + k * 0.0007]);
      for (let k = 1; k <= n; k++) P.push([50.06 + k * 0.00045, 19.93 + n * 0.0007]);
      for (let k = 1; k <= n; k++) P.push([50.06 + n * 0.00045, 19.93 + (n - k) * 0.0007]);
      for (let k = 1; k <= n; k++) P.push([50.06 + (n - k) * 0.00045, 19.93]);
      navStop(true);
      navStart(P[P.length - 1], 'Pętla', P, {prof: 'foot'});
      await new Promise(r => setTimeout(r, 300));
      const all = NAV.suf[0];
      await window.__step(50.06003, 19.930015, 90); // stoi na starcie, odrobinę bliżej ostatniego odcinka
      const o = {start: [!!NAV.arrived, NAV.left > all * 0.9]};
      let gdzie = null;
      for (let k = 0; k < P.length; k++) {
        await window.__step(P[k][0], P[k][1], 0);
        if (NAV.arrived) {
          gdzie = k / (P.length - 1);
          break;
        }
      }
      o.gdzie = gdzie;
      return o;
    });
    sprawdz(r.start.join() === 'false,true' && r.gdzie > 0.9, `pętla: ${JSON.stringify(r)}`);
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
