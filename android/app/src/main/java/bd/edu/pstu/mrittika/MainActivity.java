package bd.edu.pstu.mrittika;

import android.os.Bundle;
import android.webkit.WebView;

import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;

import com.getcapacitor.BridgeActivity;

/**
 * Mrittika's Android host.
 *
 * The only thing added to Capacitor's default is dark-mode reporting. Without
 * it the WebView answers "light" to prefers-color-scheme no matter what the
 * phone is set to, so the app's System theme option silently resolves to light
 * on every device — the setting appears to work and does nothing.
 *
 * Algorithmic darkening tells the WebView to honour the app's own night mode,
 * which makes prefers-color-scheme follow the system. The app paints its own
 * dark palette from that media query, so nothing here is auto-inverted; this
 * only makes the signal truthful.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WebView webView = getBridge().getWebView();
        if (webView != null
                && WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(webView.getSettings(), true);
        }
    }
}
