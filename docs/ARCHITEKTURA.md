# Architektura OMM – mechanizmy, których nie wolno zgubić

Cały kod aplikacji jest w `app/omm.html` (HTML + CSS + JS w jednym pliku). Natywne wtyczki Androida:
`android/app/src/main/java/io/github/ownmapmanager/omm/` (OmmBackup, OmmLock, OmmPhotos, OmmNoWebView, OmmRecNotif,
OmmGnss, OmmSys). Serwery: `docs/serwery.md`. CSP: `scripts/prepare-www.mjs`.

## Dane
- IndexedDB „omm” (mapy `DB.maps`, ślady `TRK` pod kluczem „slady”, kafle nakładek „ov:…”), ustawienia w localStorage
  `omm-*`. Kopia zapasowa: `settingsObj.prefs` = wszystkie `omm-…` poza `PREFS_SKIP` (ustawienia zależne od urządzenia
  dopisywać do PREFS_SKIP). Dane zostające przy „ustawieniach fabrycznych” – `RESET_KEEP`.
- Kosz: `trashPut` / `trashRestore` (30 dni), „Cofnij” w podpowiedzi (`toastAct`).

## Ślady GPS
- `trkProcess(rows)` – surowe pomiary (s, szer, dł, dokładność, prędkość, kierunek, wysokość) → punkty śladu.
  Kolejno: `trkDriftFix` (skoki przy złej dokładności), start od 3 dobrych pomiarów, `indoorFix`, `trkWalkMask` (mocne
  wygładzanie tylko marszu), filtr Kalmana (`kfAcc` z przyspieszeniem dośrodkowym, `kfVelR`), `stopFind` (postoje),
  upraszczanie (jazda DP 1 m, marsz 1,5 m w pasie ±3 m), ciasne zakręty jazdy – wierzchołek na przecięciu prostych.
- Każda zmiana liczenia = podbicie `TRK_ALG` (ślady przeliczane z surowych pomiarów, pytanie z „Nie pytaj więcej”).
  Test `tests/omm/testy/05-slady.test.mjs` pilnuje, żeby wynik nie zmienił się bez podbicia.
- Wzorce: marsz v106 (TRK_ALG 10), auto v121; algorytm v79 w gałęzi `slad-dobry-v79`. Samochodu i roweru nie prostować.
- Zawsze zostają: surowe pomiary + ślad OMM + ślad po edycji („Przywróć oryginał”).

## Wygląd „Mapa i krawędzie”
- Polecenia = krople (`sklCmds`, `sklChips`); sąsiednie krople łączą się w kapsułę, kropla na kropli = folder,
  schowek = dolny wiersz Panelu Dziś. Zapis `omm-uklad` = `{p|w: {v:2, s:[…], f:{…}, x:[…]}}`; `sklGet` porządkuje
  (każde polecenie dokładnie raz) i przenosi stare układy (`sklMigrate`; v134: Mapy + Ślady → „Moje”).
- Fabryczny układ (`sklFactory`): lewa kapsuła Punkt, Rysuj, Zmierz, Zdjęcie; prawa Moje, Podkład; nad nią Trening;
  u góry Szukaj i Moja pozycja; schowek: Ustawienia, Zdjęcia, Gry, Północ.
- Tło elementów: `rgba(var(--kfog), 0.88)` + `backdrop-filter: var(--kblur)` + linia `var(--line)`. Kapsuły: rysowany
  obrys (filtr SVG `SKL_INK`) nad szklanym tłem przyciętym tym samym kształtem (`.sklglass`, `clip-path: path()`).
  Kolory HUD-u liczone na elemencie (nie przez zmienną z `html`) – noc bez przyciemnionej mapy ma dzienne krople.
- Menedżer „Moje” (`menuOpen('moje')`, `mojeTabsUi`, `mojeTab`): pasek `#ktop` z zakładkami `#ktabs` (Mapy | Ślady | Zdjęcia) (przekładki rysowane filtrem `#kinkf` = `SKL_INK`), wiersz `#sh`: ‹ `#mname` `#mnew` ✕; podpowiedź pustej mapy `mHint`.
- Ikony „Tusz z plamką”: `scripts/ikony-zrodlo.mjs` → `scripts/ikony-tusz.mjs` generuje `IC`; rejestr `IC` w omm.html.

### Jeden wzór okna (v1.72, pkt 627–629)
- Style w ostatniej warstwie CSS („v1.72 (pkt 628): JEDEN WZÓR OKNA”): `.obk` (karty), `.leaflet-popup.skpop` (okienka mapy, śladów, tras),
  `.dback .dbox` (pytania i listy), `#plcard`, `#bmenu`, `#dmenu`. Tło `--kfogb` 0,975, obrys przycisków `--okln`, główny przycisk `--okzi`.
- `.okx` w każdym okienku mapy: ptaszek `.okxz` + ✕ `.okxx` (dokłada je `popupopen`); w kartach `.gtc` + `.shx`; w oknach wyboru `.dokx`
  (także obserwator `.dback` zamienia dolne „Zamknij” na ✕); nagłówek menu `okNagl()`.
- `okZwin(R, z)`: klasa `zw`, zostaje nagłówek i `.okzt` (tekst z `R._okt` albo pierwsze cztery liczby). Karty z własnym stanem (WYN, GT) mają
  `el._okz(z)`. Pociągnięcie nagłówka i dotknięcie zwiniętego paska – jeden globalny moduł zdarzeń. `okSlad()` – otwarte okno śladu / trasy.
- `okNad(el, granice)`: mapa podjeżdża, żeby obiekt był nad oknem (`pop._okB` – cały kształt).
- `poOknie(fn, wroc)`: po zamknięciu okna wraca to, z którego je otwarto (Statystyki → okno śladu, Pomoc → Ustawienia).
- Komunikaty (`.toast`): karta u dołu obok REC, a przy otwartym oknie u góry. „Wielkość napisów w oknach”: `omm-napisy` → `--npz` (zoom treści okien).

### Zapisane trasy (v1.72, pkt 627, 630)
- `t.wyc = {typ, len, up, dn, back, E, Z, start, meta}` – wycieczka (walidacja w `cleanTrk`); `t.plan` – trasa z planera; sprzed v1.72 liczby są
  w opisie (`wycDawna`, `WYC_RX`), przy zmianie opisu przechodzą do `t.wyc` (`wycZDawnej`). `trasaPopup` – jedno okno dla wszystkich trzech.
- `gtPopraw(t)` → `gtStart(null, true)` + `gtWczytaj()`; bez etapów odtwarza trasę z punktów po drodze. `GT.edit` / `PLN.edit` – zapis w miejscu,
  stara linia schowana w `trkRender`. `planStart(edit)` bierze przebieg z zapisanej linii – trasa nie zmienia się od samego otwarcia.
- `trasaDlg()` (przycisk Trasa) – dojazd, wycieczka, pętla. Wysokości w planerze najpierw z pobranej mapy (`gtProfil`), potem z serwera.

## Mapa i podkłady
- Leaflet 1.9.4 + leaflet-rotate 0.2.8. Własne panele mają „bliźniaka” na znaczniki (obracana mapa, stojące ikony).
- Podkłady `BASES`; `baseWatch` przełącza na OSM, gdy podkład nie odpowiada 8 s.
- Ortofoto Geoportalu (`GeoOrto`): z < 15 kafle WMTS StandardResolution (EPSG:3857), z ≥ 15 WMS HighResolution
  (`geoHiUrl`, 512 px na kafel 256), zapas – kafel Standard. Certyfikaty wystawców Geoportalu pobiera CI
  (`scripts/geoportal-ca.sh` → `network_security_config`).
- Noc (`html.mnight`): filtr na każdym kaflu `.leaflet-tile`.
- Nakładki WMS z pamięcią (`CachedWMS`, IndexedDB 30 dni); GDOŚ z własnym SLD.

## Zdjęcia automatyczne (v137)
- Źródła w `omm-autofoto` (`afList`): folder (`uri` z `OmmPhotos.pickFolder`), mapa, warstwa, tryb `pytaj`/`auto`, `bez` (`slad`/`pomin`), `strefy`, `od`.
  Sprawdzone pliki: IndexedDB `autofoto:<id>` (`afSeen`). `afCheck` po starcie (6 s) i po powrocie do aplikacji; czeka, gdy `afBusy()`
  (nagrywanie, nawigacja, trening) albo otwarte okno. `afAsk` – pasek `.afbar`, `afPick` – podgląd miniatur, `afImport` – pinezki `o:foto`.
- v138: zakładka Zdjęcia (`fotoSheet`): pasek `.fsa`, foldery `afSettings` w `.ffold`, skrzynka „Bez miejsca” (`omm-foto-bez`, `fotoBez*`,
  liczona w `fotoUsed` – pliki nie są sprzątane), `fotoLocPick` / `fotoRelocate` / `fotoSaveMany` (Pictures/OMM).

## Nawigacja
- `navStart` (bez trasy → ekran „Trasa” `routeScreen`), `navPos` (każdy pomiar), `navCam` (kadr i zoom: najwyżej ok.
  pół poziomu na sekundę, `navZoomSteps` – kroki zwykłej animacji Leafleta), `navRotLoop` (obrót), `navStop`.
- Stan zapisywany co chwilę (`omm-nav-stan`) – powrót po zamknięciu przez system (`navResume`).
- Głos: kolejka `SAYQ` (12 s limit, zapas speechSynthesis), wyciszenie `MUTE`; ostrzeżenie o wyciszonej głośności
  multimediów (`OmmSys.audio()`).
- Ekran: przygaszanie `#navdim`, rozjaśnienie przed manewrem (`omm-nav-przed`) i po nim (`omm-nav-po`).
- `navZoomSteps(c, z)` przyjmuje `[szer, dł]` albo `LatLng` (v140: bez zamiany na `LatLng` kamera stała od v134 – błąd
  połykał `try/catch`; teraz wpis „nawigacja: kamera…” w Diagnostyce). Test: 04-nawigacja „kamera nawigacji podąża…”.
- Wybór trasy: `body.rtpick` (ekran „Trasa”) i `body.navpick` (karta wariantów) chowają `trkP`, `trkW`, `.lyrP`, `cluP`.
- Kompas (v141): w krawędziach część kropli „poz” – `.pozn` (strzałka N, `compPos()`), dotknięcie `pozTap()`; `#compb` schowany.
- Nawigacja v141: `navOvHide` zdejmuje nakładki OV i etykiety GDOŚ, CSS `body.navon` chowa ślady, zdjęcia, obrazy, kropkę GPS;
  na przygaszonym ekranie (`navDim.on`) `navCam`/`navRotLoop` stoją, po wybudzeniu `navCam(true)`.
- Bateria v141: `ORI` (jeden nasłuch kompasu, `oriOn/oriOff`), `DOT`/`dotSync`/`dotFeed` (kropka bez własnego GPS przy
  nagrywaniu i nawigacji w aplikacji), `visIv` (zegary wyglądu tylko przy włączonym ekranie), `recDraw.dirty` (w tle bez rysowania).

## Odporność
- Dziennik `diag()`; „Wyślij raport”. Zamknięcie silnika strony przez Androida: `MainActivity.onRenderProcessGone`
  odtwarza okno, wpis w dzienniku (`OmmSys.lastGone()`); nagrywanie i nawigacja wracają same (`omm-zywy`, `omm-nav-stan`).
- Pamięć (v139): **bez `backdrop-filter`** (każda warstwa rozmycia to osobna tekstura GPU przeliczana co klatkę).
  `MainActivity.onTrimMemory` → zdarzenie `ommtrim` → `memTrim()` (keepBuffer 0, przycięcie kafli; poziom ≥ 20 – wszystkie);
  w tle (`App.pause`) też `memTrim`, po powrocie `memBack()`. Po starcie `OmmSys.exits()` (ApplicationExitInfo, Android 11+)
  → wpis „Android zamknął OMM: powód” w Diagnostyce (`omm-exit-t` – ostatni zgłoszony).

## Testy (`tests/omm/`)
- `node tests/omm/run.mjs` – wszystkie; CI uruchamia je przed budowaniem APK (zadanie `testy` w `.github/workflows/android.yml`).
- `--aktualizuj` zapisuje nowe wzorce (zrzuty zatwierdzonych widoków, wzorzec śladu, lista braków EN) – tylko świadomie.
- Bez sieci (kafle i serwery zablokowane) – wynik powtarzalny.

## Ustawienia i pomoc (v162)
- `settingsDlg`: strony deklaruje `pg(grupa, klucz, ikona, tytuł, [[grupa, nagłówek]…], () => opis, {w: słowa do szukania, up: strona nadrzędna})`,
  a `to(strona, grupa)` kieruje tam następne kontrolki (`radios`, `chk`, `lnk`, `zwin`). Nowe ustawienie = `to(…)` + kontrolka – samo trafia
  do wyszukiwarki; bieżąca strona w `omm-set-open` (odświeżenie: `settingsDlg({top}, back)`). Test 12 pilnuje, że żaden klucz nie znika.
- Pomoc: `HELP_PL` / `HELP_EN` – [ikona, temat, [[tytuł, treść]…]]; punkt do ok. 400 znaków, oba języki z tą samą liczbą punktów.

## Mapa offline (v164)
- Plik: PMTiles v3, zoom 0–14, schemat OpenMapTiles; `.github/workflows/mapa-offline.yml` (co miesiąc, 2. dnia) → wydanie
  `mapy-offline`: `<id>.pmtiles` + `spis.json` (`{id, bajty, sha256, data}`). Od v1.75 wszystkie 16 województw: lista w obu
  `matrix.woj` (nazwa z Geofabrik) i w `OM_N` musi być taka sama (test 14). Nieudane zadania
  ponawia `mapa-ponow.yml` na nowych maszynach (Geofabrik odrzuca część adresów GitHuba).
- Odczyt: `omOpen` (nagłówek), `pmDir`, `pmId` (krzywa Hilberta), `omLocal`; poza plikiem `omNet` (OpenFreeMap). Zoom < 9 – najpierw
  sieć (plik zna tylko swoje województwo). `omData` trzyma 40 kafli danych.
- Rysowanie: `OmLayer` (podkład `Mapa offline`, `_om`), `omTile` → `omPaint` + `omLabels` (napisy liczone raz na kafel danych i mieszczące
  się w nim, więc nie są ucinane). Trzy wyglądy (v1.67): `turyst`, `topo`, `zwykla` (`OM_K`, dzień / noc). Wydruk i filmy: `drawTiles` woła `omTile` zamiast obrazka. Nocą własne kolory (bez filtra CSS).
- Test: `tests/omm/testy/14-mapa-offline.test.mjs` na wycinku `tests/omm/dane/mapa-probka.pmtiles` (Łagiewniki).
- v165: skraj województwa – `omFull` (granica ze spisu) → cały kafel z sieci, bez niej `omJoin` kawałków. WebView nie zgłasza braku
  sieci (`navigator.onLine` zostaje `true`), podpowiedź „Włącz mapę offline” patrzy na błędy kafli (`omHint`). Próba na prawdziwym
  Androidzie: workflow „Próba na emulatorze” (`tests/emulator/mapa.mjs`, zrzuty w dzienniku jako base64, linie `ZRZUT`).

### Szlaki i teren (v1.67, pkt 617)
- Druga część mapy: `<id>-tur.pmtiles` (w `spis.json` pole `tur: {bajty, sha256}`; starsze wersje je pomijają). Robi ją
  `scripts/tur.py` w `mapa-offline.yml`: zadanie `obiekty` (cała Polska: szlaki i rzeki z OSM, długości, profile),
  potem `tur` (wycinek województwa + wysokości GEDTM30, CC BY 4.0). Układ PMTiles, treść własna:
  numer kafla z9 / z12 = szlaki i nazwy rzek w kaflu (JSON), `1e13 + numer` kafla z8 / z10 / z12 = wysokości 264×264
  co 0,5 m, od v1.69 w kaflu z12 także `p: [[x, y, {t rodzaj, n nazwa, h godziny, f telefon, w strona, c miejsca, l noclegi}]…]`, `2e13 + id` = cały szlak (id relacji OSM) albo rzeka (`1e12 + …`) z profilem.
- W aplikacji: `tuRaw` → `tuKaf` / `tuWys` / `tuObj`, `tuDane` (wszystko dla kafla danych), `tuCien` (cieniowanie), `tuPoz`
  (poziomice metodą „marching squares”; z14 co 20 m, na łagodnych stokach 10 m, z15+ co 10 m, opisy co 100 / 50 m).
- Dotknięcie: `obTap` → `obSzukaj` (szczyt, szlaki, rzeka pod palcem) → karty `obSzlak`, `obSzczyt`, `obRzeka` (`.obk`).
  Czas pieszo: 4 km/h oraz 300 m w górę / 500 m w dół na godzinę (większy + połowa mniejszego).
- Pobieranie: `omBrak` mówi, której części brakuje; `omGet` pobiera je po kolei; usuwanie kasuje obie.

### Miejsca, drogi i obszary pod palcem (v1.69, pkt 621)
- Kolejność: `obTap` (szczyt → ikona albo nazwa miejscowości `obIkona` → szlaki → rzeka) → GDOŚ → BDL → `obTlo` (droga → budynek →
  woda → las / łąka → park). `obTlo` nie działa przy otwartej karcie: takie dotknięcie tylko ją zamyka.
- `obIkona` szuka w gotowym układzie napisów (`omLabels`, pole `fe`), więc klikalne jest dokładnie to, co widać. Godziny, telefon
  i liczbę miejsc dokłada `obOpis` z pliku „tur” (ta sama nazwa do 200 m albo ten sam rodzaj do 45 m).
- `obObszar` składa obszar pocięty na kafle: idzie do sąsiadów przez brzegi kafli, tnie obrysy do kafla (`obTnij`) i łączy koniec odcinka
  z najbliższym początkiem po drugiej stronie. Najwyżej 60 kafli z14, park najpierw z14, potem z11 i z8. Zapisane pole: sam obrys,
  do 800 punktów (`obPole`), bez dziur, bo pola OMM ich nie mają.
- Drzewka `omDrzewa`: miejsca liczone z położenia na świecie, od zbliżenia 13, tylko w lasach (`drz` w paletach `turyst` i `topo`).

### Planowanie wycieczki (v1.68 pkt 619, przebudowane w v1.70 pkt 622 i 624)
- `mode = 'gt'`, stan `GT`, trzy fazy: `zaz` (zaznaczanie do `Z`, bez potwierdzania; `gtPrzelacz` zaznacza i odznacza, `hz` – cofanie),
  `uloz` (pieszo / rower, start, meta) i `trasa` (etapy `E`, poprawki palcem). `gtDalej` wraca do zaznaczania.
- Zaznaczenie: `p` – miejsce (`sh` – punkt pośredni z przytrzymania, `src` – własny obiekt), `s` – szlak (`ids` – wszystkie szlaki tą samą
  ścieżką; wybór przy układaniu: pieszo pieszy, rowerem rowerowy) albo własna linia czy ślad (`wl`).
- Kolejność: `gtKolej` – do 6 rzeczy wszystkie ustawienia, więcej: wstawianie i poprawki. Koszt jak w `gtUklad`: metr po szlaku 0,3,
  poza nim 1,7; `gtNaSzlaku` – dotknięcie wskazuje szlak, nie miejsce (500 m luzu; bez luzu, gdy zaznaczone są same szlaki albo szlak
  upuszczono palcem – `tw`).
- Odcinki: `gtDoj` – pamięć `GT_LEG`, potem `gtTel` (telefon, niżej), na końcu serwer: `gtRazem` jednym zapytaniem o wszystkie odcinki
  (`gtPotnij` dzieli trasę), a gdy się nie uda, `gtDoj1` po kolei (BRouter `hiking-mountain` / profil `tur`, zapasowo Valhalla). Potem `gtWejscia` (wejście na
  szlak po prawdziwych ścieżkach) i `gtOmijaj` (odcinek po już zajętej drodze liczony drugi raz z `nogos` o wadze 4).
- Palcem: `gtUchwyt` (kółka na szlaku), `gtCiagnij` / `gtUpusc` (przytrzymany odcinek). `gtHist` – cofanie zmian trasy, szkic
  `omm-gt-szkic` (`v: 2`, 7 dni). Zaznaczanie napisów wyłączone na mapie i kartach (pkt 623) – Android przerywał nim przeciąganie.
- Zapis: ślad bez czasu w Śladach; „Nawiguj” – `routeNavDlg` jak po linii. Test: 16-trasa-po-szlakach.

### Trasy liczone w telefonie (v1.71, pkt 626)
- `siKaf` – sieć z warstwy `transportation` kafla z14 (`siBuduj`), po jednym kaflu, dopiero gdy szukanie do niego dojdzie; `SI_K` do 140
  kafli. Skrzyżowania w kaflach nie zawsze mają wspólny wierzchołek, więc dokładane są styki: koniec linii na cudzej linii (2,6 jednostki,
  ok. 1 m) i przecięcia na tym samym poziomie (`brunnel` + `layer`). Kafle łączą się przez węzły na brzegu (do 6 jednostek).
- Koszt = metry × mnożnik: `siPieszo`, `siRower`; po szlaku × `SI_SZ` (0,8); rower dopłaca za strome ścieżki od 8%, drogi od 10%.
  `siTrasa(A, B, {r, om, zyje})` – A*, do 8 najbliższych miejsc na drogach przy każdym końcu (na przełaj × 3), `om` – zajęta droga (× 5).
- `K.nie` – kafel niepełny (skraj mapy bez internetu): przy działającym internecie liczy wtedy serwer. Dalej niż 30 km – serwer.
- Próba 26.12: 60 losowych odcinków 0,6–9 km (Łagiewniki, Łódź, Jaworzno, Beskidy, Spała, Jura, Katowice) pieszo i rowerem: wszystkie
  znalezione, mediana 32 ms; przy tych samych końcach długość jak w BRouterze `shortest` (sprawdzone 12 najbardziej podejrzanych).

### Szukanie miejsc z mapy (v1.71, pkt 625)
- `scripts/nazwy.py` (zadanie `opublikuj` w mapa-offline.yml) czyta kafle z14 gotowej mapy i dopisuje do `-tur` wpisy `3e13 + 0…3`: rodzaje,
  nazwy, numery rodzajów, położenie (0,5 MB na 50 tys. miejsc). Starsze wersje aplikacji ich nie widzą.
- `miSpis` wczytuje spis przy otwarciu Szukaj (zwalnia po 3 min), `miSzukaj({q | cat, b, ile})` – słowa od początku słów, od najbliższego
  (`miSkad`: Twoja pozycja, gdy ją widać, inaczej środek mapy). Rodzaje `VT_CATS` z `nix` (parki, rzeki, parkingi) idą po staremu z kafli widoku.
- `WYN` – wyniki na mapie: `wynPokaz` (pinezki, karta z listą), `wynRuch` (przycisk po przesunięciu), `wynTutaj` (szukanie w widoku; poza mapą
  kafle z sieci, potem Nominatim w granicach widoku), `wynOtworz` (karta miejsca). Test: 17-w-telefonie.

## Kafle bez odpowiedzi (v1.67, pkt 614)
- `kafPilnuj` co 4 s: kafel podkładu lub nakładki bez odpowiedzi od 8 s albo z błędem jest pobierany ponownie, a warstwa,
  która została na innym zbliżeniu niż mapa – ustawiana od nowa (`_resetView`). Wpisy w Diagnostyce. Test: 15-kafle.

## Numer wersji i sklep (v1.67, pkt 616 i 618)
- `APP_VER = 'v1.67'` → `www/version.txt` 167 (versionCode) i `www/version-name.txt` 1.67 (versionName, tag, nazwa pliku).
  Po 1.99 jest 2.00. Numer wewnętrzny zawsze rośnie, więc aktualizacja z v166 działa.
- `android.yml` buduje z jednego przygotowania APK (wydanie `v1.67`) i AAB (wydanie `sklep`), sprawdza, że mają tę samą treść.
