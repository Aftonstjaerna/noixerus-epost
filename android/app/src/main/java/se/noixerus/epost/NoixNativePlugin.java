package se.noixerus.epost;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.MimeTypeMap;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Collections;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * Noixerus E-post – inbyggda funktioner för Android:
 * TCP/TLS-anslutningar (IMAP, POP3, SMTP), tillfällig server för kontosynk,
 * krypterad lagring i Android Keystore, filer, aviseringar och statusfältets färg.
 */
@CapacitorPlugin(
    name = "NoixNative",
    permissions = { @Permission(strings = { Manifest.permission.CAMERA }, alias = "camera") }
)
public class NoixNativePlugin extends Plugin {

    private static final String KEY_ALIAS = "noixerus-epost";
    private static final String CHANNEL = "nya_brev";

    private final Map<Integer, Conn> socks = new ConcurrentHashMap<>();
    private final Map<Integer, ServerSocket> servers = new ConcurrentHashMap<>();
    private final AtomicInteger nextId = new AtomicInteger(1);
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private int notifyId = 100;

    private static class Conn {
        Socket socket;
        OutputStream out;
        volatile boolean closed = false;
        volatile boolean pauseReader = false;
        volatile Thread reader;
        final ExecutorService writer = Executors.newSingleThreadExecutor();
    }

    // ------------------------------------------------------------ sockets

    @PluginMethod
    public void connect(final PluginCall call) {
        final String host = call.getString("host");
        final int port = call.getInt("port", 993);
        final boolean tls = call.getBoolean("tls", false);
        pool.execute(() -> {
            try {
                Socket plain = new Socket();
                plain.connect(new InetSocketAddress(host, port), 20000);
                Socket s = plain;
                if (tls) s = wrapTls(plain, host, port);
                int id = nextId.getAndIncrement();
                Conn c = new Conn();
                c.socket = s;
                c.out = s.getOutputStream();
                socks.put(id, c);
                startReader(id, c, !tls);
                JSObject r = new JSObject();
                r.put("id", id);
                call.resolve(r);
            } catch (Exception e) {
                call.reject(friendly(e, host, port));
            }
        });
    }

    private Socket wrapTls(Socket plain, String host, int port) throws Exception {
        plain.setSoTimeout(30000);
        SSLSocketFactory f = (SSLSocketFactory) SSLSocketFactory.getDefault();
        SSLSocket ssl = (SSLSocket) f.createSocket(plain, host, port, true);
        ssl.setSoTimeout(30000);
        ssl.startHandshake();
        if (!HttpsURLConnection.getDefaultHostnameVerifier().verify(host, ssl.getSession())) {
            ssl.close();
            throw new Exception("Serverns certifikat gäller inte för " + host);
        }
        ssl.setSoTimeout(0);
        return ssl;
    }

    private String friendly(Exception e, String host, int port) {
        if (e instanceof UnknownHostException) return "Hittar inte servern " + host + ". Kontrollera namnet och internetanslutningen.";
        if (e instanceof SocketTimeoutException) return "Ingen kontakt med " + host + ":" + port + ".";
        String m = e.getMessage() == null ? e.toString() : e.getMessage();
        if (m.contains("ECONNREFUSED")) return "Servern " + host + " vägrade anslutning på port " + port + ".";
        if (m.toLowerCase().contains("certificate") || m.contains("Trust anchor")) return "Serverns certifikat är ogiltigt (" + host + ").";
        return m;
    }

    /** Läser data i en egen tråd. Okrypterade anslutningar läses med kort timeout så att läsningen kan pausas inför STARTTLS. */
    private void startReader(final int id, final Conn c, final boolean pollable) {
        Thread t = new Thread(() -> {
            byte[] buf = new byte[32768];
            try {
                if (pollable) c.socket.setSoTimeout(250);
                InputStream in = c.socket.getInputStream();
                while (!c.closed && !c.pauseReader) {
                    int n;
                    try {
                        n = in.read(buf);
                    } catch (SocketTimeoutException te) {
                        continue;
                    }
                    if (n < 0) break;
                    if (n == 0) continue;
                    JSObject m = new JSObject();
                    m.put("id", id);
                    m.put("type", "data");
                    m.put("data", Base64.encodeToString(buf, 0, n, Base64.NO_WRAP));
                    notifyListeners("sock", m);
                }
            } catch (Exception e) {
                if (!c.closed && !c.pauseReader) {
                    JSObject m = new JSObject();
                    m.put("id", id);
                    m.put("type", "error");
                    m.put("error", e.getMessage() == null ? e.toString() : e.getMessage());
                    notifyListeners("sock", m);
                }
            }
            if (!c.pauseReader) {
                c.closed = true;
                socks.remove(id);
                try { c.socket.close(); } catch (Exception ignored) {}
                c.writer.shutdown();
                JSObject m = new JSObject();
                m.put("id", id);
                m.put("type", "close");
                notifyListeners("sock", m);
            }
        }, "noix-sock-" + id);
        c.reader = t;
        t.start();
    }

    @PluginMethod
    public void write(PluginCall call) {
        final Conn c = socks.get(call.getInt("id", -1));
        if (c == null || c.closed) { call.reject("Anslutningen är stängd"); return; }
        final byte[] data = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        c.writer.execute(() -> {
            try {
                c.out.write(data);
                c.out.flush();
            } catch (Exception e) {
                try { c.socket.close(); } catch (Exception ignored) {}
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void startTls(final PluginCall call) {
        final int id = call.getInt("id", -1);
        final String host = call.getString("host");
        final Conn c = socks.get(id);
        if (c == null) { call.reject("Ingen anslutning"); return; }
        pool.execute(() -> {
            try {
                c.pauseReader = true;
                Thread r = c.reader;
                if (r != null) r.join(3000);
                // vänta tills tidigare skrivningar har gått iväg
                c.writer.submit(() -> null).get();
                c.socket.setSoTimeout(0);
                Socket ssl = wrapTls(c.socket, host, c.socket.getPort());
                c.socket = ssl;
                c.out = ssl.getOutputStream();
                c.pauseReader = false;
                startReader(id, c, false);
                call.resolve();
            } catch (Exception e) {
                c.pauseReader = false;
                call.reject("STARTTLS misslyckades: " + friendly(e, host, 0));
            }
        });
    }

    @PluginMethod
    public void close(PluginCall call) {
        Conn c = socks.remove(call.getInt("id", -1));
        if (c != null) {
            c.closed = true;
            try { c.socket.close(); } catch (Exception ignored) {}
            c.writer.shutdown();
        }
        call.resolve();
    }

    @PluginMethod
    public void listen(final PluginCall call) {
        final String host = call.getString("host", "0.0.0.0");
        final int port = call.getInt("port", 0);
        pool.execute(() -> {
            try {
                final ServerSocket ss = new ServerSocket();
                ss.setReuseAddress(true);
                ss.bind(new InetSocketAddress(InetAddress.getByName(host), port));
                final int sid = nextId.getAndIncrement();
                servers.put(sid, ss);
                Thread acc = new Thread(() -> {
                    while (!ss.isClosed()) {
                        try {
                            Socket s = ss.accept();
                            int id = nextId.getAndIncrement();
                            Conn c = new Conn();
                            c.socket = s;
                            c.out = s.getOutputStream();
                            socks.put(id, c);
                            JSObject m = new JSObject();
                            m.put("sid", sid);
                            m.put("id", id);
                            m.put("remote", s.getInetAddress().getHostAddress());
                            notifyListeners("srv", m);
                            startReader(id, c, false);
                        } catch (Exception e) {
                            if (ss.isClosed()) break;
                        }
                    }
                }, "noix-server-" + sid);
                acc.start();
                JSObject r = new JSObject();
                r.put("sid", sid);
                r.put("port", ss.getLocalPort());
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Kunde inte starta servern: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void unlisten(PluginCall call) {
        ServerSocket ss = servers.remove(call.getInt("sid", -1));
        if (ss != null) try { ss.close(); } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void addresses(PluginCall call) {
        JSArray list = new JSArray();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && !a.isLoopbackAddress()) list.put(a.getHostAddress());
                }
            }
        } catch (Exception ignored) {}
        JSObject r = new JSObject();
        r.put("list", list);
        call.resolve(r);
    }

    // ------------------------------------------------------------ krypterad lagring

    private SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) return ((KeyStore.SecretKeyEntry) ks.getEntry(KEY_ALIAS, null)).getSecretKey();
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return kg.generateKey();
    }

    @PluginMethod
    public void encrypt(PluginCall call) {
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key());
            byte[] iv = c.getIV();
            byte[] ct = c.doFinal(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
            byte[] out = new byte[1 + iv.length + ct.length];
            out[0] = (byte) iv.length;
            System.arraycopy(iv, 0, out, 1, iv.length);
            System.arraycopy(ct, 0, out, 1 + iv.length, ct.length);
            JSObject r = new JSObject();
            r.put("data", Base64.encodeToString(out, Base64.NO_WRAP));
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Kunde inte kryptera: " + e.getMessage());
        }
    }

    @PluginMethod
    public void decrypt(PluginCall call) {
        try {
            byte[] in = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            int ivLen = in[0];
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, in, 1, ivLen));
            byte[] pt = c.doFinal(in, 1 + ivLen, in.length - 1 - ivLen);
            JSObject r = new JSObject();
            r.put("text", new String(pt, StandardCharsets.UTF_8));
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Kunde inte dekryptera: " + e.getMessage());
        }
    }

    // ------------------------------------------------------------ filer och länkar

    @PluginMethod
    public void openUrl(PluginCall call) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(call.getString("url")));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("Kunde inte öppna länken");
        }
    }

    private static String mimeFor(String name, String fallback) {
        String ext = MimeTypeMap.getFileExtensionFromUrl(name.replace(" ", "_"));
        String m = ext == null ? null : MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase());
        return m != null ? m : (fallback != null ? fallback : "application/octet-stream");
    }

    private static String safeName(String name) {
        String n = name == null ? "bilaga" : name.replaceAll("[\\\\/:*?\"<>|]+", "_");
        return n.isEmpty() ? "bilaga" : n;
    }

    @PluginMethod
    public void saveDownload(final PluginCall call) {
        final String name = safeName(call.getString("name"));
        final String mime = mimeFor(name, call.getString("mime"));
        final byte[] data = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        pool.execute(() -> {
            try {
                Context ctx = getContext();
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Noixerus");
                    ContentResolver cr = ctx.getContentResolver();
                    Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) throw new Exception("Kunde inte skapa filen");
                    try (OutputStream os = cr.openOutputStream(uri)) { os.write(data); }
                } else {
                    File dir = new File(ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Noixerus");
                    if (!dir.exists()) dir.mkdirs();
                    try (FileOutputStream fo = new FileOutputStream(new File(dir, name))) { fo.write(data); }
                }
                JSObject r = new JSObject();
                r.put("name", "Noixerus/" + name);
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Kunde inte spara: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void openFile(final PluginCall call) {
        final String name = safeName(call.getString("name"));
        final byte[] data = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        pool.execute(() -> {
            try {
                Context ctx = getContext();
                File dir = new File(ctx.getCacheDir(), "bilagor");
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, name);
                try (FileOutputStream fo = new FileOutputStream(f)) { fo.write(data); }
                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", f);
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, mimeFor(name, null));
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(Intent.createChooser(i, "Öppna med").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                call.resolve();
            } catch (Exception e) {
                call.reject("Det finns ingen app som kan öppna filen.");
            }
        });
    }

    // ------------------------------------------------------------ aviseringar och utseende

    @PluginMethod
    public void showNotification(PluginCall call) {
        try {
            Context ctx = getContext();
            if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                getActivity().requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 4711);
                call.resolve();
                return;
            }
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm.getNotificationChannel(CHANNEL) == null) {
                    nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Nya brev", NotificationManager.IMPORTANCE_DEFAULT));
                }
            }
            Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            PendingIntent pi = PendingIntent.getActivity(ctx, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(android.R.drawable.sym_action_email)
                .setContentTitle(call.getString("title", "Nytt brev"))
                .setContentText(call.getString("body", ""))
                .setAutoCancel(true)
                .setContentIntent(pi);
            NotificationManagerCompat.from(ctx).notify(notifyId++, b.build());
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    // Väntar på svaret från användaren, så att kameran inte startas innan behörigheten finns
    @PluginMethod
    public void requestCamera(PluginCall call) {
        if (getPermissionState("camera") == com.getcapacitor.PermissionState.GRANTED) {
            call.resolve();
            return;
        }
        requestPermissionForAlias("camera", call, "cameraPermsCallback");
    }

    @PermissionCallback
    private void cameraPermsCallback(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void setBars(final PluginCall call) {
        final String color = call.getString("color", "#ffffff");
        final String bottom = call.getString("bottom", color);
        getActivity().runOnUiThread(() -> {
            try {
                int top = Color.parseColor(color);
                int bot = Color.parseColor(bottom);
                Window w = getActivity().getWindow();
                w.setStatusBarColor(Color.TRANSPARENT);
                w.setNavigationBarColor(bot);
                View content = getActivity().findViewById(android.R.id.content);
                if (content != null) content.setBackgroundColor(bot);
                WindowInsetsControllerCompat ic = new WindowInsetsControllerCompat(w, w.getDecorView());
                ic.setAppearanceLightStatusBars(luminance(top) > 0.6);
                ic.setAppearanceLightNavigationBars(luminance(bot) > 0.6);
            } catch (Exception ignored) {}
            call.resolve();
        });
    }

    private static double luminance(int c) {
        return (0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)) / 255.0;
    }

    @PluginMethod
    public void setFullscreen(final PluginCall call) {
        final boolean on = call.getBoolean("on", false);
        final Boolean under = call.getBoolean("under", null);
        final String mode = call.getString("mode", null);
        if (mode != null || under != null) {
            android.content.SharedPreferences.Editor e = getContext().getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).edit();
            if (mode != null) e.putString("barMode", mode);
            if (under != null) e.putBoolean("under", under);
            e.apply();
        }
        getActivity().runOnUiThread(() -> {
            if (getActivity() instanceof MainActivity) {
                MainActivity a = (MainActivity) getActivity();
                if (a.barsHidden != on || under != null) {
                    a.barsHidden = on;
                    if (under != null) a.underCutout = under;
                    a.applySystemUi();
                }
                JSObject r = new JSObject();
                r.put("sat", a.currentSat());
                call.resolve(r);
            } else call.resolve();
        });
    }

    @PluginMethod
    public void insets(PluginCall call) {
        JSObject r = new JSObject();
        r.put("sat", getActivity() instanceof MainActivity ? ((MainActivity) getActivity()).currentSat() : 0);
        call.resolve(r);
    }

    @PluginMethod
    public void info(PluginCall call) {
        String name = null;
        try { name = Settings.Global.getString(getContext().getContentResolver(), "device_name"); } catch (Exception ignored) {}
        if (name == null || name.isEmpty()) name = Build.MANUFACTURER + " " + Build.MODEL;
        JSObject r = new JSObject();
        r.put("device", name);
        r.put("sdk", Build.VERSION.SDK_INT);
        call.resolve(r);
    }
}
