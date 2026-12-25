package com.swadconnect.customer;

import android.os.Bundle;
import android.content.res.Configuration;
import com.getcapacitor.BridgeActivity;

/** Keep the web view synchronized with Android's accessibility text setting.
 *  The app still offers its independent Display size preference.
 */
public class MainActivity extends BridgeActivity {
    private void applySystemTextSize() {
        if (getBridge() != null && getBridge().getWebView() != null) {
            int textZoom = Math.max(1, Math.round(getResources().getConfiguration().fontScale * 100));
            getBridge().getWebView().getSettings().setTextZoom(textZoom);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applySystemTextSize();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applySystemTextSize();
    }

    @Override
    public void onResume() {
        super.onResume();
        applySystemTextSize();
    }
}
