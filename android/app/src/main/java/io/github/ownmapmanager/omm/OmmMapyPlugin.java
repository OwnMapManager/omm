package io.github.ownmapmanager.omm;

import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * v164 (pkt 595): mapy offline – pobieranie dużego pliku mapy (PMTiles) do pamięci aplikacji i odczyt jego kawałków.
 *
 * Bezpieczeństwo: pobierać wolno tylko z wydania „mapy-offline” repozytorium OMM (stały początek adresu, https),
 * nazwa mapy to tylko małe litery i myślniki (bez ścieżek), plik jest przyjmowany dopiero po zgodności rozmiaru
 * i sumy SHA-256. Pliki leżą w katalogu bez kopii zapasowej (getNoBackupFilesDir), niedostępnym dla innych aplikacji.
 * Bez nowych uprawnień.
 *
 * Autor: Paweł Jewuła · OMM – Own Map Manager
 */
@CapacitorPlugin(name = "OmmMapy")
public class OmmMapyPlugin extends Plugin {

    private static final String BASE = "https://github.com/OwnMapManager/omm/releases/download/mapy-offline/";
    private static final long MAX = 3L * 1024 * 1024 * 1024;
    private static final int MAX_READ = 8 * 1024 * 1024;

    private final ExecutorService down = Executors.newSingleThreadExecutor();
    private final ExecutorService reads = Executors.newFixedThreadPool(2);
    private volatile boolean stop = false;
    private volatile boolean busy = false;

    private File dir() {
        File d = new File(getContext().getNoBackupFilesDir(), "mapy");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private static boolean okId(String id) {
        return id != null && id.matches("[a-z][a-z-]{1,40}");
    }

    private File file(String id) {
        return new File(dir(), id + ".pmtiles");
    }

    /** Pobrane mapy: [{id, bytes, at}] i wolne miejsce. */
    @PluginMethod
    public void list(PluginCall call) {
        JSArray a = new JSArray();
        File[] fs = dir().listFiles();
        if (fs != null) for (File f : fs) {
            String n = f.getName();
            if (!n.endsWith(".pmtiles")) continue;
            JSObject o = new JSObject();
            o.put("id", n.substring(0, n.length() - 8));
            o.put("bytes", f.length());
            o.put("at", f.lastModified());
            a.put(o);
        }
        JSObject r = new JSObject();
        r.put("maps", a);
        r.put("free", dir().getUsableSpace());
        r.put("busy", busy);
        call.resolve(r);
    }

    /** Pobranie z postępem (zdarzenie „postep”); przerwane pobieranie wznawia się od miejsca przerwania. */
    @PluginMethod
    public void download(PluginCall call) {
        final String id = call.getString("id");
        final String sha = call.getString("sha256", "");
        final long bytes = call.getData().optLong("bytes", 0);
        if (!okId(id) || sha == null || !sha.matches("[0-9a-f]{64}") || bytes <= 0 || bytes > MAX) {
            call.reject("Zły opis mapy.");
            return;
        }
        synchronized (this) {
            if (busy) {
                call.reject("Trwa już pobieranie.");
                return;
            }
            busy = true;
            stop = false;
        }
        down.execute(() -> {
            try {
                fetch(id, sha, bytes);
                JSObject r = new JSObject();
                r.put("id", id);
                busy = false;
                call.resolve(r);
            } catch (Exception e) {
                busy = false;
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage(), stop ? "PRZERWANO" : "BLAD");
            }
        });
    }

    private void fetch(String id, String sha, long bytes) throws Exception {
        File part = new File(dir(), id + "." + sha.substring(0, 12) + ".part");
        File[] old = dir().listFiles();
        if (old != null) for (File f : old) { // resztki poprzednich wersji tej mapy
            if (f.getName().startsWith(id + ".") && f.getName().endsWith(".part") && !f.equals(part)) f.delete();
        }
        long have = part.exists() ? part.length() : 0;
        if (have > bytes) {
            part.delete();
            have = 0;
        }
        if (dir().getUsableSpace() < bytes - have + 50L * 1024 * 1024) throw new Exception("Za mało wolnego miejsca w telefonie.");
        if (have < bytes) {
            HttpURLConnection c = (HttpURLConnection) new URL(BASE + id + ".pmtiles").openConnection();
            try {
                c.setConnectTimeout(20000);
                c.setReadTimeout(30000);
                c.setRequestProperty("User-Agent", "OMM-OwnMapManager");
                c.setRequestProperty("Accept-Encoding", "identity");
                if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
                int code = c.getResponseCode();
                if (code != 200 && code != 206) throw new Exception("Serwer odpowiedział: HTTP " + code);
                if (!"https".equals(c.getURL().getProtocol())) throw new Exception("Połączenie bez szyfrowania – przerwano.");
                boolean append = code == 206 && have > 0;
                if (!append) have = 0;
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part, append)) {
                    byte[] b = new byte[64 * 1024];
                    long last = 0;
                    int n;
                    while ((n = in.read(b)) > 0) {
                        if (stop) throw new Exception("Przerwano pobieranie.");
                        have += n;
                        if (have > bytes) throw new Exception("Plik jest większy niż powinien.");
                        out.write(b, 0, n);
                        long now = System.currentTimeMillis();
                        if (now - last > 300) {
                            last = now;
                            step(id, have, bytes, false);
                        }
                    }
                    out.getFD().sync();
                }
            } finally {
                c.disconnect();
            }
        }
        if (part.length() != bytes) {
            if (part.length() > bytes) part.delete();
            throw new Exception("Połączenie zerwane – pobieranie można wznowić.");
        }
        step(id, bytes, bytes, true);
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (FileInputStream in = new FileInputStream(part)) {
            byte[] b = new byte[256 * 1024];
            int n;
            while ((n = in.read(b)) > 0) {
                if (stop) throw new Exception("Przerwano pobieranie.");
                md.update(b, 0, n);
            }
        }
        StringBuilder h = new StringBuilder();
        for (byte x : md.digest()) h.append(String.format("%02x", x));
        if (!h.toString().equals(sha)) {
            part.delete();
            throw new Exception("Plik jest uszkodzony (zła suma kontrolna) – pobierz ponownie.");
        }
        File f = file(id);
        if (f.exists() && !f.delete()) throw new Exception("Nie udało się podmienić starej mapy.");
        if (!part.renameTo(f)) throw new Exception("Nie udało się zapisać mapy.");
    }

    private void step(String id, long done, long total, boolean check) {
        JSObject o = new JSObject();
        o.put("id", id);
        o.put("done", done);
        o.put("total", total);
        o.put("check", check);
        notifyListeners("postep", o);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        stop = true;
        call.resolve();
    }

    /** Kawałek pliku mapy jako base64. */
    @PluginMethod
    public void read(PluginCall call) {
        final String id = call.getString("id");
        final long off = call.getData().optLong("offset", -1);
        final int len = call.getData().optInt("length", 0);
        if (!okId(id) || off < 0 || len <= 0 || len > MAX_READ) {
            call.reject("Zły zakres.");
            return;
        }
        reads.execute(() -> {
            try (RandomAccessFile f = new RandomAccessFile(file(id), "r")) {
                if (off + len > f.length()) {
                    call.reject("Zakres poza plikiem.");
                    return;
                }
                byte[] b = new byte[len];
                f.seek(off);
                f.readFully(b);
                JSObject r = new JSObject();
                r.put("data", Base64.encodeToString(b, Base64.NO_WRAP));
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Nie udało się odczytać mapy.");
            }
        });
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String id = call.getString("id");
        if (!okId(id)) {
            call.reject("Zła nazwa mapy.");
            return;
        }
        File[] fs = dir().listFiles();
        if (fs != null) for (File f : fs) if (f.getName().startsWith(id + ".")) f.delete();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        stop = true;
        down.shutdown();
        reads.shutdown();
        super.handleOnDestroy();
    }
}
