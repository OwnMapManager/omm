# Zmiany natywne v147 – do audytu przy następnej paczce

## OmmSys – mowa nawigacji i dziennik dźwięku (pkt 516)
Plik: `android/app/src/main/java/io/github/ownmapmanager/omm/OmmSysPlugin.java`

- `speak({text, lang, rate, volume})` – własna obsługa `android.speech.tts.TextToSpeech`. Silnik tworzony **dopiero przy
  pierwszym komunikacie** (wcześniej wtyczka mowy tworzyła go przy starcie OMM). Dźwięk z atrybutami
  `USAGE_ASSISTANCE_NAVIGATION_GUIDANCE` / `CONTENT_TYPE_SPEECH`; przed komunikatem `requestAudioFocus` z
  `AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK` (inne aplikacje tylko ściszają dźwięk), po komunikacie fokus oddawany
  (`abandonAudioFocusRequest`). Kolejka `QUEUE_ADD`; wywołanie kończy się po `onDone`/`onError`/`onStop`.
- `stopSpeak()` – `tts.stop()`, zamyka oczekujące wywołania, oddaje fokus.
- `audioState()` – `AudioManager.isMusicActive`, tryb, `getActivePlaybackConfigurations()` (tylko rodzaj użycia i treści –
  Android nie podaje, która aplikacja gra), czy OMM trzyma fokus, stan silnika mowy. Tylko do lokalnej Diagnostyki.
- `handleOnDestroy` – `tts.shutdown()`, oddanie fokusu.

## Usunięta wtyczka @capacitor-community/text-to-speech
- `package.json`, `package-lock.json`, `android/capacitor.settings.gradle`, `android/app/capacitor.build.gradle`.
- Jej wpis do manifestu przeniesiony do `android/app/src/main/AndroidManifest.xml`: `<queries>` z intencją
  `android.intent.action.TTS_SERVICE` (Android 11+ – widoczność silnika mowy). **Bez nowych uprawnień.**

Do sprawdzenia: czy atrybuty nawigacyjne nie zmieniają głośności komunikatów (na większości telefonów ten sam suwak co
multimedia; ostrzeżenie OMM o wyciszonej głośności multimediów zostaje).
