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
  v158 (pkt 567, wariant D wybrany przez Pawła 17.12): rondo z góry bez pierścienia – wjazd od dołu, droga po rondzie
  (przeciwnie do zegara), grot zjazdu pod kątem z kształtu trasy (`navRbAng`), krótkie kreski mijanych zjazdów, numer w środku; przyciski paska 46×42 z ikoną 25 px; odległość zawsze 6 px pod rysunkiem
  strzałki, długie wartości (ponad 6 znaków) mniejszą czcionką (`nlong`);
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
  średnia na odcinku; wyłącznik `omm-nav-foto`. v158 (pkt 566): przy objeździe bez zapasowego serwera OSRM (nie zna
  wykluczeń); trasa, która i tak idzie omijanym odcinkiem (ponad połowa jego punktów ≤ 15 m), to porażka – do 4 ponowień,
  na przemian przycinane ~150 m od początku i od końca; potem „Nie znalazłem objazdu”, czerwona linia znika; przy
  sukcesie „Objazd wyznaczony, N minut dłużej”.
- **Fotoradary – baza i znak (v159, pkt 569, zgoda Pawła 20.12)**: baza całej Polski z OSM (`scripts/fotoradary.mjs`,
  workflow „Fotoradary (OSM)” co tydzień → gałąź `dane`, plik `fotoradary-pl.json` z raw.githubusercontent.com),
  w telefonie klucz `fotoradary-pl` (poza kopią), odświeżana co 7 dni (`camDbRefresh`); na trasie w Polsce liczone
  lokalnie (`navCamBuild`, fotoradar ≤ 35 m od trasy, odcinkowy – początek i koniec ≤ 45 m, w kierunku jazdy), poza
  Polską / bez pliku – Overpass (ponowienie 30 s, potem 2 min). Znak pod prawą częścią karty (`navCamShow`, `.ncam`):
  okrągły znak ograniczenia (bez limitu – aparat), „FOTORADAR” + odległość, w odcinkowym „ODCINKOWY · reszta km” +
  średnia; żółty, czerwony przy prędkości > limit + 2 (odcinkowy – średnia > limit); przy wyciszonym głosie wibracja.
- **v160 (pkt 570–574, zgoda Pawła 20.12)**: plakietka fotoradaru (`navCamShow`/`navCamPlace`, `.ncam`) – osobny element
  8 px pod lewą kolumną karty, szerokość kolumny (118 px), szkło jak karta + obrys tuszem (#sklink) + zabarwienie:
  zielone – prędkość ≤ limit + 2 (odcinkowy – średnia ≤ limit), czerwone – powyżej, żółte – limit nieznany; w środku znak,
  Twoja prędkość (km/h), „FOTORADAR”/„ODCINKOWY”/„KAMERA” i odległość / „śr. N”. Kamery na czerwone światło (OSM
  enforcement=traffic_signals, pole `red` w bazie, głos ok. 10 s / ≥ 150 m przed). Ekran jasny od zapowiedzi manewru
  (≤ 2 km, `NAV.holdMan`) do manewru i od komunikatu fotoradaru / kamery do minięcia, w odcinkowym ostatnie 500 m
  (`NAV.camHold`). Liczby słownie w głosie (`plWords`, `refSay`, `limSay`: „ograniczenie do pięćdziesięciu”, „w drogę
  numer czterysta osiemdziesiąt osiem”). Miejsce auta po nawigacji samochodem bez REC (`navCarPark`: postój ≥ 8 s
  ≤ 300 m od celu po dojeździe albo przy ✕; nie w strefach dom/praca).
- **v165 (pkt 609, zgoda Pawła 23.12)**: w odcinkowym, gdy średnia przekroczy limit (o ≥ 1 km/h, po 15 s) – raz głos
  „Średnia za wysoka, dziewięćdziesiąt sześć” (wyciszony – wibracja) i jasny ekran przy „przyciemniaj”; powtórka po zejściu
  średniej do limitu − 1 i ponownym przekroczeniu.
- **v166 (pkt 610–612, zgoda Pawła 23.12)**: niebieska, przezroczysta tablica drogowa (wariant A2, `.nzn`, `navZnShow`) pod
  paskiem karty na prawo od strzałki – tylko autem przy rondzie, zjeździe i rozwidleniu z drogowskazem albo pasami w danych:
  numer drogi, kierunek (z kilku miast to, które powtarza się dalej na trasie – to samo mówi głos), „zjazd 3 z ronda /
  trzymaj się prawej / zjazd 36”, strzałki pasów 32×40 (właściwe jasne); od ok. minuty jazdy przed (1–3 km) do minięcia,
  przyciski mapy zjeżdżają pod nią. Jasność, kompas i wyciszenie stuknięciem zostają na następną nawigację (wyciszenie
  treningu osobno; „na 15 minut / 1 godzinę / do końca” jednorazowe). „Bez płatnych” obejmuje przeliczanie i Objazd.
  Plakietka odcinkowego pod średnią pokazuje „koniec za 3,2 km” (pkt 613).
- **v161 (pkt 580, 581, 588, zgoda Pawła 22.12)**: kilka urządzeń na jednym skrzyżowaniu (≤ 120 m trasy; fotoradary
  ≤ 60 m) = jedno ostrzeżenie; urządzenie z kierunkiem w OSM (`from` → `to`/`force`/`device`, pole az w bazie) odpada, gdy
  kierunek dojazdu różni się o ≥ 75°, bez kierunku ostrzega zawsze. Po zamknięciu aplikacji w trasie nawigacja wraca
  (`navResume`: w nagrywaniu do 15 min od razu, inaczej pytanie, do 2 h). Instrukcja planera tylko z ⋮ → „Jak to działa”.
- **v1.72 (pkt 635, zgoda Pawła 26.12)**: nawigacja po pętli (start i meta do 150 m od siebie) – w pierwszej połowie trasy koniec
  się nie liczy przy szukaniu postępu (`navPos`), więc ruszenie ze startu nie kończy się od razu „Na miejscu”.
- **v1.67 (pkt 615, zgoda Pawła 24.12, wariant A1)**: cel nawigacji w jednej wąskiej linii (`.ncel`, `navCelShow`: flaga i nazwa,
  13 px, za długa ucięta „…”) pod paskiem karty, na prawo od strzałki; widoczny całą jazdę, znika tylko, gdy w tym miejscu jest
  niebieska tablica drogowa. Cel bez nazwy – miejscowość i ulica z mapy.
- **Komunikaty głosowe nawigacji**: zapowiedź manewru, zejście ze śladu z kierunkiem powrotu, dojazd; mowa przez OmmSys
  z przyciszaniem muzyki (v147); wyciszenie w karcie. v158 (pkt 563, zgoda Pawła 14.12): „Komunikaty głosowe: Krótkie”
  (domyślne, `navShortMan`, `navZa`) – rondo „Za 300 metrów na rondzie drugi zjazd, droga 475, kierunek Wrocław”
  (numer drogi i kierunek z manewru zjazdu typ 27 / drogowskazu, tylko gdy są; bez nazw rond), skręt: droga z numerem –
  sam numer („w drogę 488”), bez numeru – nazwa ulicy („w Piotrkowską”); „Pełne” (`omm-nav-glos=pelne`) – teksty
  Valhalli jak dawniej. v158 (pkt 565): w trakcie rozmowy (tryb dźwięku 1–3: dzwonek, rozmowa, komunikator) głos
  nawigacji i treningu milknie (`inCall`), po rozmowie jedno powtórzenie najbliższego manewru (≤ 1,5 km); wyłącznik
  „Mów też podczas rozmów” (`omm-nav-rozmowa`).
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
Test: tests/omm/testy/11-v161.test.mjs (wznowienie, kamery – skrzyżowanie i kierunek), tests/omm/testy/08-nawigacja-zatwierdzona.test.mjs (karta L, zjazd z trasy + głos, przygaszanie, budzenie przed
manewrem / na postoju / co dystans, nakładki w nagrywaniu i w Pracy, Objazd (też trasa przez omijany odcinek), krótkie komunikaty, cisza w rozmowie, tablica z pasami, pamiętane ustawienia, bez płatnych, fotoradary (dane udawane; baza w telefonie i znak pod kartą), nawigacja z nagrywaniem; zrzut karty tests/omm/zrzuty/nawigacja-karta.png) oraz tests/omm/testy/04-nawigacja.test.mjs (start
i koniec, kamera, kompas).
Ręcznie (tylko przy zmianach w okolicy): głos w telefonie (przyciszanie muzyki, Android Auto), przygaszanie przy
zablokowanym ekranie, przeliczanie trasy po zjeździe samochodem (serwer tras).
