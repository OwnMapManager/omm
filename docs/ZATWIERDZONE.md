# Zatwierdzone przez Pawła („zostawiamy”)

Każdy wpis jest chroniony testem w `tests/omm/` (zachowanie i/lub zrzut ekranu w rozmiarze telefonu, wzorce w
`tests/omm/zrzuty/`). CI uruchamia testy przed każdym wydaniem – nieudany test wstrzymuje wydanie.

Zmiana dotykająca wpisu poniżej: najpierw „to rusza zatwierdzone X” do Pawła i czekać na zgodę; dopiero potem nowy
wzorzec (`node tests/omm/run.mjs --aktualizuj`) i data zmiany przy wpisie.

## Wpis – wzór
```
### <nazwa> – etap <N>, <data>
Co: …
Jak działa: …
Test: tests/omm/testy/<plik> › <nazwa testu>; zrzut: tests/omm/zrzuty/<nazwa>.png
Ręcznie (tylko przy zmianach w okolicy): …
```

## Lista
### Nawigacja – etap 1, 10.12.2026 (Paweł: „temat nawigacji na ten moment zakończony – ochroniłbym te mechanizmy przed zmianami”)
Co (stan v153/v154):
- **Karta nawigacji u góry w kształcie L** (v152, pkt 537–538): tło `.ncgl` z clip-path i rysowany obrys z jednej ścieżki
  (`navCardShape`); w górnym pasku miejscowość albo ostrzeżenie (`navLocShow`, klasa `nlw`) i przyciski bez kółek:
  jasność, zmiana celu / przystanek, wyciszenie, ✕ (stonowana czerwień `--krec`, v153). Duża strzałka manewru w oliwce
  `#4f6d39` z tuszem (`navMvSvg`, rozmiar 90) 7 px pod przerywaną linią (`navArrAlign`), numer zjazdu w kółku ronda;
  odległość do manewru POD strzałką; bez tekstu manewru (`.nst` ukryte); obok strzałki wiersz „km · min” po lewej
  i flaga mety z godziną przyjazdu po prawej.
- **Liczenie postępu i zjazdu z trasy** (`navPos`): postęp po zagęszczonej trasie; odległość od trasy `NAV.offW` liczona
  także do odcinka, który już minąłeś (v153, pkt 539); ostrzeżenie „⚠ N m od trasy/śladu” od 40 m – w pasku karty,
  wpis w Diagnostyce najwyżej co 30 s; samochodem/rowerem po drogach zamiast alarmu przeliczanie trasy; bez powiadomień
  systemowych o zejściu.
- **Zmiana za zgodą Pawła 12.12.2026 (v155, pkt 555–556)** – opisana niżej w punktach „Przygaszanie” i „Co widać”.
- **Objazd i fotoradary (v156, pkt 558–559, zgoda Pawła 12.12)**: przycisk „Objazd” w karcie (`navDetour`) – omija
  1 / 2 / 4 km trasy przed Tobą (Valhalla `exclude_polygons`, BRouter `nogos`; gdy start leży w wykluczeniu, początek
  odcinka przesuwa się co ~150 m), czerwona przerywana linia, dotknięcie po 8 s – „Cofnąć objazd?”; autem fotoradary
  i odcinkowy pomiar z OSM (`navCamFetch`, `navCamTick`) – głos ok. 20 s / min. 400 m przed, napis w pasku karty,
  średnia na odcinku; wyłącznik `omm-nav-foto`.
- **Komunikaty głosowe nawigacji**: zapowiedź manewru („Za 40 metrów. Skręć w lewo.”), zejście ze śladu z kierunkiem
  powrotu, dojazd; mowa przez OmmSys z przyciszaniem muzyki (v147); wyciszenie w karcie.
- **Przygaszanie i budzenie ekranu** (`navDim`): przy „przyciemniaj” po 15 s jazdy całkiem czarny ekran, mapa stoi;
  budzi ostrzeżenie, dojazd, dotyk i – wg okna „Rozjaśniaj ekran” (wspólne z treningiem, przytrzymanie żarówki
  w karcie, `trnWakeDlg`) – manewr (`navLeadM`: samo = autem wcześnie 30 s / min. 300 m, rowerem i pieszo krótko
  8 s / min. 30 m; krótko, ok. 15 s, wcześnie, nie), postój (cały + 5 s), co dystans, na jak długo (v155);
  w nawigacji postój i co dystans tylko po wyborze w oknie (v157, pkt 561).
- **Co widać na mapie w nawigacji**: tylko podkład, trasa, Ty i punkty z map (ślady, zdjęcia, nakładki schowane – wracają
  po zakończeniu) + znaczniki „wzdłuż trasy”; dotknięcie mapy nie otwiera okienek śladów. Od v155: z nakładek zostają
  „Zanocuj w lesie” i ochrona przyrody GDOŚ (z podpisami); nakładki tak samo w nagrywaniu i treningu (`mapCleanUpd`);
  w trybie Praca nic nie znika (klasa `wpraca`).
- **Kamera i kompas**: kamera jedzie za Tobą z przybliżeniem zależnym od prędkości, po przesunięciu palcem wraca sama
  po ok. 5 s; kompas = strzałka N w kropli „Moja pozycja”; zoom w nawigacji krokami.
- **Nawigacja z nagrywaniem**: kropla Nagraj pokazuje ■, a jej etykieta pauzę i czas nagrania (v153).
Test: tests/omm/testy/08-nawigacja-zatwierdzona.test.mjs (karta L, zjazd z trasy + głos, przygaszanie, budzenie przed
manewrem / na postoju / co dystans, nakładki w nagrywaniu i w Pracy, Objazd, fotoradary (dane udawane), nawigacja z nagrywaniem; zrzut karty tests/omm/zrzuty/nawigacja-karta.png) oraz tests/omm/testy/04-nawigacja.test.mjs (start
i koniec, kamera, kompas).
Ręcznie (tylko przy zmianach w okolicy): głos w telefonie (przyciszanie muzyki, Android Auto), przygaszanie przy
zablokowanym ekranie, przeliczanie trasy po zjeździe samochodem (serwer tras).
