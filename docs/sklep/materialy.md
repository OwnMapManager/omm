# Google Play – materiały do konsoli (pkt 616)

Aplikacja: `io.github.ownmapmanager.omm`. Plik AAB: powstaje przy każdym wydaniu razem z APK (`android.yml`) → wydanie `sklep`, plik `omm-sklep-vN.NN.aab`.
Treść taka sama jak w APK (od v1.67: bez nieoficjalnych map Google i linków do wpłat w całej aplikacji). Po publikacji wpisać adres sklepu w `APP_SKLEP` w `app/omm.html`.

## Podpis (WAŻNE)
Przy pierwszym wgraniu w „Integralność aplikacji / Podpisywanie aplikacji przez Google Play” **nie** przyjmować klucza
wygenerowanego przez Google, tylko wybrać własny klucz (obecny klucz OMM „omm2”). Inaczej wersja ze sklepu i wersja z GitHuba
nie będą się nawzajem aktualizować. Android 7–8: APK z GitHuba jest tam podpisany starszym kluczem – przejście wymaga ponownej instalacji.

Zrzuty z telefonu (1080×1920): `docs/sklep/zrzuty/pl-*.png` i `en-*.png`, po 5 na język, w kolejności z nazwy.

## Karta w sklepie – polski
**Nazwa (≤ 30):** OMM – Own Map Manager

**Krótki opis (≤ 80):** Rysuj, mierz, zapisuj miejsca i ślady GPS. Dane zostają w telefonie.

**Pełny opis:**
OMM (Own Map Manager) to Twoja prywatna mapa. Zapisujesz miejsca, rysujesz pola i linie, mierzysz, nagrywasz ślady i prowadzisz się do celu. Bez konta, bez reklam i bez śledzenia.

RYSOWANIE I POMIARY
• Punkty z ikoną, opisem i zdjęciami, ułożone w mapy i warstwy
• Rysowanie pól, linii i okręgów z podpisem powierzchni i długości
• Pomiar odległości i powierzchni, także z narożników z GPS
• Obrys działki ewidencyjnej w Polsce jako gotowe pole

ŚLADY I TRENING
• Nagrywanie trasy także przy zgaszonym ekranie
• Długość, czas, prędkość i profil wysokości
• Bieg, marsz, rower i inne aktywności

WYCIECZKI PO SZLAKACH, TAKŻE BEZ INTERNETU
• Wygodne planowanie: dotykasz szlaków i miejsc na mapie, a OMM układa z nich trasę
• Pieszo i rowerem trasę liczy sam telefon z pobranej mapy, nawet bez zasięgu
• Przebieg poprawisz, przeciągając linię palcem
• Długość i czas widzisz jeszcze przed wyjściem

NAWIGACJA I TRASY
• Pieszo, rowerem i autem, z komunikatami głosowymi
• Własne profile rowerowe i pętle po okolicy
• Tablice z kierunkiem i pasami oraz trasy bez płatnych dróg

MAPY
• OpenStreetMap, mapy turystyczne, ortofotomapa i mapy Geoportalu
• Szlaki, ochrona przyrody, mapy leśne
• Mapa bez internetu dla całej Polski, pobierasz tylko potrzebne województwa

TWOJE DANE SĄ TWOJE
• Wszystko zapisuje się w telefonie
• Kopia zapasowa tam, gdzie wskażesz, także zaszyfrowana hasłem
• Eksport i import GPX, KML i GeoJSON
• Otwarty kod źródłowy

Dla ciekawskich: w OMM ukryliśmy kilka małych gier.

Mapy internetowe, trasy, wyszukiwanie i pogoda wymagają internetu. Dane map pochodzą od społeczności OpenStreetMap i urzędów i mogą zawierać błędy. W drodze pierwszeństwo mają znaki i przepisy.

OMM nie jest aplikacją urzędową i nie reprezentuje żadnej instytucji państwowej. Źródła danych urzędowych: https://www.geoportal.gov.pl, https://www.bdl.lasy.gov.pl, https://www.gov.pl/web/gdos

## Karta w sklepie – angielski
**Title:** OMM – Own Map Manager

**Short description:** Draw, measure, save places and record GPS tracks. Data stays on your phone.

**Full description:**
OMM (Own Map Manager) is your own private map. Save places, draw areas and lines, measure, record tracks and navigate. No account, no ads, no tracking.

DRAWING AND MEASURING
• Points with icons, descriptions and photos, organised in maps and layers
• Areas, lines and circles labelled with size and length
• Distance and area measurement, also from GPS corners
• Land parcel outlines in Poland as ready-made areas

TRACKS AND WORKOUTS
• Recording also with the screen off
• Distance, time, speed and elevation profile
• Running, walking, cycling and more

TRAIL TRIPS, ALSO OFFLINE
• Easy planning: tap trails and places on the map and OMM builds a route from them
• Walking and cycling trips are computed on your phone from the downloaded map, even with no signal
• Adjust the route by dragging the line with your finger
• See distance and time before you set off

NAVIGATION AND ROUTES
• On foot, by bike and by car, with voice prompts
• Own cycling profiles and round trips
• Direction signs, lane arrows and toll-free routes

MAPS
• OpenStreetMap, tourist maps and Polish Geoportal imagery
• Trails, nature protection and forest maps
• Offline map of all of Poland, download only the provinces you need

YOUR DATA IS YOURS
• Everything is stored on your phone
• Backup wherever you choose, optionally encrypted
• GPX, KML and GeoJSON import and export
• Open source

For the curious: a few small games are hidden in OMM.

Online maps, routing, search and weather need internet access. Map data comes from the OpenStreetMap community and public offices and may contain errors. Road signs and traffic law always take precedence.

OMM is not a government app and does not represent any public institution. Sources of official data: https://www.geoportal.gov.pl, https://www.bdl.lasy.gov.pl, https://www.gov.pl/web/gdos

## Ustawienia aplikacji w konsoli
- Kategoria: Mapy i nawigacja. Bezpłatna, bez reklam, bez zakupów w aplikacji.
- Grupa docelowa: 18+ (albo 16+); nie jest kierowana do dzieci. Ocena treści przesłana 30.12.2026: PEGI 3, USK 6.
- Dostęp do aplikacji: wszystko dostępne bez logowania.
- Polityka prywatności: https://github.com/OwnMapManager/omm/blob/main/docs/prywatnosc.md
- Kraje na start: Polska (test zamknięty). Ostrzeganie o fotoradarach jest w części krajów zabronione, więc kraje dodawać świadomie.

## Bezpieczeństwo danych (Data safety) – propozycja odpowiedzi
Zatwierdza Paweł; przed wysłaniem porównać z aktualnymi definicjami w formularzu.
- Czy aplikacja zbiera lub udostępnia dane: **tak** (Google liczy jako zbieranie także wysłanie punktu do serwera).
- **Lokalizacja przybliżona i dokładna**: zbierana i udostępniana (pogoda i nazwa miejsca pytają obce serwery także bez osobnej czynności użytkownika),
  nie „efemerycznie” (nie mamy wpływu na dzienniki tych serwerów), opcjonalna, cel: działanie aplikacji. Autor jej nie otrzymuje.
- **Historia wyszukiwania w aplikacji**: jak wyżej (wpisany adres trafia do Nominatim).
- Zdjęcia, pliki, kontakty, identyfikatory urządzenia, diagnostyka, zdrowie i fitness: nie są zbierane.
- Szyfrowanie podczas przesyłania: tak (tylko https). Konta: nie ma. Prośba o usunięcie danych: **nie** (autor nic nie przechowuje,
  a danych z obcych serwerów usunąć nie może; dane w telefonie usuwa Reset aplikacji).

## Usługa na pierwszym planie – typ „location”
**Opis:** Użytkownik sam uruchamia nagrywanie śladu, trening albo nawigację przyciskiem w aplikacji. Aplikacja musi wtedy odczytywać
położenie także przy zgaszonym ekranie, inaczej ślad miałby dziury, a nawigacja by zamilkła. Trwa to do naciśnięcia „Zakończ”,
a przez cały czas widać powiadomienie. (OMM nie prosi o ACCESS_BACKGROUND_LOCATION).

**Film (30–60 s, nagranie ekranu, link do YouTube „niepubliczny”):**
1. Otwórz OMM, pokaż mapę.
2. Naciśnij „Nagraj” (REC) i zgódź się na lokalizację.
3. Rozwiń pasek powiadomień i pokaż powiadomienie nagrywania.
4. Zgaś ekran na kilkanaście sekund i przejdź kawałek.
5. Włącz ekran i pokaż, że ślad się wydłużył.
6. Naciśnij ■, zakończ i pokaż, że powiadomienie zniknęło.
