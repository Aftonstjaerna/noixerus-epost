package se.noixerus.epost;

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    static final String PREFS = "noixerus";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NoixNativePlugin.class);
        registerPlugin(UpdatePlugin.class);
        super.onCreate(savedInstanceState);
        applySystemUi();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applySystemUi();
    }

    /** Statusraden: dold just nu (styrs av appen – automatiskt vid skrollning, alltid eller aldrig). */
    boolean barsHidden = false;
    /** Rita innehåll ända upp, även bakom kamerahålet. */
    boolean underCutout = false;
    private int lastSat = -1;
    private boolean prefsLoaded = false;

    void loadPrefs() {
        android.content.SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        barsHidden = "hidden".equals(p.getString("barMode", "auto"));
        underCutout = p.getBoolean("under", false);
    }

    /**
     * Appen ritas alltid kant till kant. Hur långt ner det översta innehållet måste börja
     * (statusraden eller kamerahålet) skickas till webbsidan som CSS-variabeln --sat,
     * så att knappar och rubriker aldrig hamnar bakom kameran.
     */
    void applySystemUi() {
        if (!prefsLoaded) { prefsLoaded = true; loadPrefs(); }
        Window w = getWindow();
        WindowCompat.setDecorFitsSystemWindows(w, false);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        w.setStatusBarColor(android.graphics.Color.TRANSPARENT);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (barsHidden) c.hide(WindowInsetsCompat.Type.statusBars());
        else c.show(WindowInsetsCompat.Type.statusBars());

        View content = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
            Insets bottom = insets.getInsets(WindowInsetsCompat.Type.navigationBars() | WindowInsetsCompat.Type.ime());
            Insets status = insets.getInsets(WindowInsetsCompat.Type.statusBars());
            Insets cut = insets.getInsets(WindowInsetsCompat.Type.displayCutout());
            v.setPadding(bottom.left, 0, bottom.right, bottom.bottom);
            int top = status.top > 0 ? status.top : (underCutout ? 0 : cut.top);
            pushSat(top);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(content);
    }

    void pushSat(int px) {
        float d = getResources().getDisplayMetrics().density;
        final int css = Math.round(px / d);
        lastSat = css;
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(
                    "window.__noixSat=" + css + ";document.documentElement.style.setProperty('--sat','" + css + "px');", null));
            }
        } catch (Exception ignored) {}
    }

    int currentSat() { return Math.max(lastSat, 0); }
}
