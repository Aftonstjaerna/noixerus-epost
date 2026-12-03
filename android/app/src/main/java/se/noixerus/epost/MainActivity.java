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
        super.onCreate(savedInstanceState);
        applySystemUi();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applySystemUi();
    }

    boolean isFullscreen() {
        return getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("fullscreen", true);
    }

    /**
     * Appen ritas kant till kant. I fullskärmsläge döljs statusraden och innehållet går ända upp,
     * även runt kamerahålet. Navigeringsfältet och tangentbordet hanteras med utfyllnad längst ner.
     */
    void applySystemUi() {
        final boolean full = isFullscreen();
        Window w = getWindow();
        WindowCompat.setDecorFitsSystemWindows(w, false);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = full
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            w.setAttributes(lp);
        }
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (full) c.hide(WindowInsetsCompat.Type.statusBars());
        else c.show(WindowInsetsCompat.Type.statusBars());

        View content = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
            Insets bottom = insets.getInsets(WindowInsetsCompat.Type.navigationBars() | WindowInsetsCompat.Type.ime());
            Insets top = insets.getInsets(WindowInsetsCompat.Type.statusBars());
            v.setPadding(bottom.left, isFullscreen() ? 0 : top.top, bottom.right, bottom.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(content);
    }
}
