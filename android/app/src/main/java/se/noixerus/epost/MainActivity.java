package se.noixerus.epost;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NoixNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
