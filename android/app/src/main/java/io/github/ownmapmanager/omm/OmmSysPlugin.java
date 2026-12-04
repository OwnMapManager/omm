package io.github.ownmapmanager.omm;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * v133: drobne informacje systemowe dla OMM (bez uprawnień).
 *
 * audio    – głośność multimediów (STREAM_MUSIC – tym kanałem mówi nawigacja) i jej maksimum, tryb dzwonka;
 *            OMM ostrzega na starcie nawigacji, gdy komunikaty nie będą słyszalne (pkt 454),
 * lastGone – czy Android zamknął silnik strony (WebView) od ostatniego startu – OMM odtwarza wtedy okno
 *            zamiast się wyłączać (MainActivity) i zapisuje to w dzienniku (pkt 440); odczyt kasuje znacznik.
 * exits    – v139 (pkt 471): powody ostatnich zamknięć procesu OMM podane przez Androida 11+
 *            (ApplicationExitInfo: brak pamięci, awaria, ANR, zamknięcie przez użytkownika…) z pamięcią w chwili śmierci;
 *            do dziennika OMM – pewna diagnoza zamiast domysłów. Bez uprawnień, tylko własny proces.
 * memory   – v139: pamięć telefonu (wolna / całkowita / czy system uważa, że jest mało) i pamięć OMM (PSS).
 * speak / stopSpeak – v147 (pkt 516): mowa nawigacji. Silnik mowy uruchamiany dopiero przy PIERWSZYM komunikacie
 *            (wcześniej wtyczka mowy startowała razem z OMM), dźwięk jako „wskazówki nawigacji”
 *            (USAGE_ASSISTANCE_NAVIGATION_GUIDANCE) z chwilowym fokusem „ścisz innych” (AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
 *            oddawanym zaraz po komunikacie – muzyka (np. YouTube przez Android Auto) tylko przycicha i gra dalej.
 * audioState – v147 (pkt 516): co teraz gra w telefonie (rodzaje aktywnych odtwarzaczy, bez nazw aplikacji – Android ich
 *            nie podaje), czy gra muzyka i czy OMM trzyma fokus dźwięku – do Diagnostyki.
 *
 * Autor: Paweł Jewuła · OMM – Own Map Manager
 */
@CapacitorPlugin(name = "OmmSys")
public class OmmSysPlugin extends Plugin {

    static final String PREFS = "omm-sys";

    private TextToSpeech tts = null;
    private int ttsState = 0; // 0 – brak, 1 – uruchamia się, 2 – gotowy, -1 – błąd
    private final List<Runnable> ttsWait = new ArrayList<>();
    private final Map<String, PluginCall> ttsCalls = new HashMap<>();
    private AudioFocusRequest focusReq = null;
    private boolean focusHeld = false;
    private int utt = 0;

    private AudioManager am() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    private AudioAttributes navAttrs() {
        return new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build();
    }

    private void focusTake() {
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                if (focusReq == null) focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                    .setAudioAttributes(navAttrs())
                    .setOnAudioFocusChangeListener(fc -> {})
                    .build();
                focusHeld = am().requestAudioFocus(focusReq) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            } else {
                focusHeld = am().requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            }
        } catch (Exception e) {
            focusHeld = false;
        }
    }

    private void focusDrop() {
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                if (focusReq != null) am().abandonAudioFocusRequest(focusReq);
            } else am().abandonAudioFocus(null);
        } catch (Exception e) {}
        focusHeld = false;
    }

    private void ttsEnsure(Runnable then) {
        if (ttsState == 2) {
            then.run();
            return;
        }
        ttsWait.add(then);
        if (ttsState == 1) return;
        ttsState = 1;
        try {
            tts = new TextToSpeech(getContext(), st -> new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> {
                // po przypisaniu pola tts (onInit bywa wołane bardzo wcześnie)
                ttsState = st == TextToSpeech.SUCCESS && tts != null ? 2 : -1;
                if (ttsState == 2) {
                    tts.setAudioAttributes(navAttrs());
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String id) {}

                        @Override
                        public void onDone(String id) {
                            ttsEnd(id, null);
                        }

                        @Override
                        public void onError(String id) {
                            ttsEnd(id, "błąd silnika mowy");
                        }

                        @Override
                        public void onStop(String id, boolean interrupted) {
                            ttsEnd(id, null);
                        }
                    });
                }
                List<Runnable> w = new ArrayList<>(ttsWait);
                ttsWait.clear();
                for (Runnable r : w) r.run();
            }));
        } catch (Exception e) {
            ttsState = -1;
            List<Runnable> w = new ArrayList<>(ttsWait);
            ttsWait.clear();
            for (Runnable r : w) r.run();
        }
    }

    private synchronized void ttsEnd(String id, String err) {
        PluginCall c = ttsCalls.remove(id);
        if (ttsCalls.isEmpty()) focusDrop();
        if (c == null) return;
        if (err != null) c.reject(err);
        else c.resolve();
    }

    @PluginMethod
    public void speak(PluginCall call) {
        final String text = call.getString("text", "");
        final String lang = call.getString("lang", "pl-PL");
        final float rate = call.getFloat("rate", 1f);
        final float vol = call.getFloat("volume", 1f);
        new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> ttsEnsure(() -> {
            if (ttsState != 2 || tts == null) {
                call.reject("silnik mowy niedostępny");
                return;
            }
            try {
                String id = "omm" + (++utt);
                synchronized (this) {
                    ttsCalls.put(id, call);
                }
                tts.setLanguage(Locale.forLanguageTag(lang));
                tts.setSpeechRate(rate);
                Bundle b = new Bundle();
                b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, vol);
                focusTake();
                if (tts.speak(text, TextToSpeech.QUEUE_ADD, b, id) != TextToSpeech.SUCCESS) ttsEnd(id, "mowa odrzucona");
            } catch (Exception e) {
                focusDrop();
                call.reject(String.valueOf(e.getMessage()));
            }
        }));
    }

    @PluginMethod
    public void stopSpeak(PluginCall call) {
        try {
            if (tts != null) tts.stop();
        } catch (Exception e) {}
        synchronized (this) {
            for (PluginCall c : ttsCalls.values()) c.resolve();
            ttsCalls.clear();
        }
        focusDrop();
        call.resolve();
    }

    @PluginMethod
    public void audioState(PluginCall call) {
        JSObject r = new JSObject();
        try {
            AudioManager a = am();
            r.put("music", a.isMusicActive());
            r.put("mode", a.getMode());
            r.put("ommFocus", focusHeld);
            r.put("tts", ttsState);
            JSArray arr = new JSArray();
            if (Build.VERSION.SDK_INT >= 26)
                for (AudioPlaybackConfiguration c : a.getActivePlaybackConfigurations()) {
                    JSObject o = new JSObject();
                    o.put("usage", c.getAudioAttributes().getUsage());
                    o.put("content", c.getAudioAttributes().getContentType());
                    arr.put(o);
                }
            r.put("active", arr);
        } catch (Exception e) {
            r.put("error", String.valueOf(e.getMessage()));
        }
        call.resolve(r);
    }

    @Override
    protected void handleOnDestroy() {
        try {
            if (tts != null) tts.shutdown();
        } catch (Exception e) {}
        focusDrop();
    }

    @PluginMethod
    public void audio(PluginCall call) {
        JSObject r = new JSObject();
        try {
            AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            r.put("media", am.getStreamVolume(AudioManager.STREAM_MUSIC));
            r.put("max", am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
            r.put("ringer", am.getRingerMode()); // 0 cisza, 1 wibracja, 2 normalny
        } catch (Exception e) {
            r.put("error", String.valueOf(e.getMessage()));
        }
        call.resolve(r);
    }

    @PluginMethod
    public void lastGone(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSObject r = new JSObject();
        r.put("t", p.getLong("goneT", 0));
        r.put("crash", p.getBoolean("goneCrash", false));
        r.put("n", p.getInt("goneN", 0));
        p.edit().remove("goneT").remove("goneCrash").remove("goneN").apply();
        call.resolve(r);
    }

    @PluginMethod
    public void exits(PluginCall call) {
        JSObject r = new JSObject();
        JSArray arr = new JSArray();
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
                for (ApplicationExitInfo e : am.getHistoricalProcessExitReasons(getContext().getPackageName(), 0, 8)) {
                    JSObject o = new JSObject();
                    o.put("t", e.getTimestamp());
                    o.put("reason", e.getReason());
                    o.put("status", e.getStatus());
                    o.put("importance", e.getImportance());
                    o.put("pssMb", Math.round(e.getPss() / 1024.0));
                    o.put("rssMb", Math.round(e.getRss() / 1024.0));
                    o.put("desc", String.valueOf(e.getDescription()));
                    o.put("proc", String.valueOf(e.getProcessName()));
                    arr.put(o);
                }
            }
        } catch (Exception ex) {
            r.put("error", String.valueOf(ex.getMessage()));
        }
        r.put("exits", arr);
        call.resolve(r);
    }

    @PluginMethod
    public void memory(PluginCall call) {
        JSObject r = new JSObject();
        try {
            ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            r.put("availMb", Math.round(mi.availMem / 1048576.0));
            r.put("totalMb", Math.round(mi.totalMem / 1048576.0));
            r.put("low", mi.lowMemory);
            android.os.Debug.MemoryInfo dm = new android.os.Debug.MemoryInfo();
            android.os.Debug.getMemoryInfo(dm);
            r.put("pssMb", Math.round(dm.getTotalPss() / 1024.0));
        } catch (Exception ex) {
            r.put("error", String.valueOf(ex.getMessage()));
        }
        call.resolve(r);
    }
}
