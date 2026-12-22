# Zmiany natywne v164 – do audytu przy następnej paczce

## OmmMapy – mapy offline (pkt 595)
Plik: `android/app/src/main/java/io/github/ownmapmanager/omm/OmmMapyPlugin.java`. **Bez nowych uprawnień.**

- `download({id, sha256, bytes})` – pobiera `https://github.com/OwnMapManager/omm/releases/download/mapy-offline/<id>.pmtiles`
  (początek adresu na stałe w kodzie, GitHub przekierowuje na swój serwer plików, po przekierowaniu nadal wymagane https).
  `id` tylko `[a-z][a-z-]*`. Plik przyjmowany dopiero po zgodności rozmiaru i SHA-256; przerwane pobieranie wznawiane (Range).
- `list()`, `read({id, offset, length})` (najwyżej 8 MB naraz, tylko z plików map), `remove({id})`, `cancel()`.
- Pliki w `getNoBackupFilesDir()/mapy` – prywatne, poza kopią systemową.
- Suma i rozmiar pochodzą z `spis.json` w tym samym wydaniu – chronią przed uszkodzeniem pliku, nie przed przejęciem
  repozytorium (tak samo jak samo APK).

## Plik mapy
Robi go `.github/workflows/mapa-offline.yml` (Geofabrik + Planetiler z przypiętą sumą kontrolną); zapis do wydania w osobnym
zadaniu, które nie uruchamia kodu z sieci. W aplikacji plik jest tylko danymi: własny dekoder, rysowanie na płótnie.
