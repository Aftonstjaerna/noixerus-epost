package se.noixerus.epost;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/** Automatisk uppdatering: kollar senaste versionen på GitHub och installerar APK:n efter bekräftelse. */
@CapacitorPlugin(name = "NoixUpdate")
public class UpdatePlugin extends Plugin {

    static final String BASE = "https://github.com/Aftonstjaerna/noixerus-epost/releases/download/senaste/";

    @PluginMethod
    public void check(PluginCall call) {
        new Thread(() -> {
            try {
                String body = get(BASE + "update-android.json");
                JSONObject m = new JSONObject(body);
                String remote = m.optString("version", "");
                String local = getContext().getPackageManager()
                    .getPackageInfo(getContext().getPackageName(), 0).versionName;
                JSObject out = new JSObject();
                if (!remote.isEmpty() && isNewer(remote, local)) {
                    out.put("version", remote);
                    out.put("url", m.optString("url", ""));
                    out.put("sha256", m.optString("sha256", ""));
                    out.put("platform", "android");
                }
                call.resolve(out);
            } catch (Exception e) {
                call.resolve(new JSObject());
            }
        }).start();
    }

    @PluginMethod
    public void install(PluginCall call) {
        final String url = call.getString("url", "");
        final String sha = call.getString("sha256", "");
        new Thread(() -> {
            try {
                if (url.isEmpty()) { call.reject("Ingen uppdatering att installera"); return; }
                PackageManager pm = getContext().getPackageManager();
                if (Build.VERSION.SDK_INT >= 26 && !pm.canRequestPackageInstalls()) {
                    Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName()));
                    s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(s);
                    call.reject("Tillåt installation från Noixerus E-post, tryck sedan på Uppdatera igen");
                    return;
                }
                File dest = new File(getContext().getCacheDir(), "uppdatering.apk");
                String hash = downloadTo(url, dest);
                if (!sha.isEmpty() && !hash.equalsIgnoreCase(sha)) {
                    dest.delete();
                    call.reject("Filen är inte den som publicerades (kontrollsumman stämmer inte)");
                    return;
                }
                Uri uri = FileProvider.getUriForFile(getContext(),
                    getContext().getPackageName() + ".fileprovider", dest);
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
                call.resolve();
            } catch (Exception e) {
                call.reject("Uppdateringen misslyckades: " + e.getMessage());
            }
        }).start();
    }

    private static String get(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
        try (InputStream in = c.getInputStream()) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } finally {
            c.disconnect();
        }
    }

    /** Laddar ner till dest och returnerar SHA-256 i hex. */
    private static String downloadTo(String url, File dest) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(60000);
        if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                md.update(buf, 0, n);
            }
        } finally {
            c.disconnect();
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    /** Jämför versioner som "0.10.4" (samma logik som i webbappen). */
    static boolean isNewer(String remote, String local) {
        String[] a = remote.split("\\."), b = local.split("\\.");
        int n = Math.max(a.length, b.length);
        for (int i = 0; i < n; i++) {
            int x = i < a.length ? parse(a[i]) : 0;
            int y = i < b.length ? parse(b[i]) : 0;
            if (x != y) return x > y;
        }
        return false;
    }

    private static int parse(String s) {
        try { return Integer.parseInt(s.trim()); } catch (Exception e) { return 0; }
    }
}
