package com.vocalis.singing;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

/**
 * The phone's Back button goes to the previous Vocalis screen (WebView history).
 * Only when there is no earlier screen does it leave the app.
 */
public class MainActivity extends BridgeActivity {
    private OnBackPressedCallback backToPreviousScreen;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        backToPreviousScreen = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge() != null ? getBridge().getWebView() : null;
                if (web != null && web.canGoBack()) {
                    web.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        };
        getOnBackPressedDispatcher().addCallback(this, backToPreviousScreen);
    }

    @Override
    public void onResume() {
        super.onResume();
        if (backToPreviousScreen != null) backToPreviousScreen.setEnabled(true);
    }
}
