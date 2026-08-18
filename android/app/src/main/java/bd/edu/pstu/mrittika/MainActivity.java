package bd.edu.pstu.mrittika;

import android.os.Bundle;
import android.webkit.WebView;

import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;

import com.getcapacitor.BridgeActivity;

/**
 * P@SN's Android host.
 *
 * The only thing added to Capacitor's default is dark-mode reporting. Without
 * it the WebView answers "light" to prefers-color-scheme no matter what the
 * phone is set to, so the app's System theme option silently resolves to light
 * on every device — the setting appears to work and does nothing.
 *
 * Algorithmic darkening tells the WebView to honour the app's own night mode,
 * which makes prefers-color-scheme follow the system.
 *
 * It comes with a condition the web side must hold up: the WebView will
 * auto-invert any page that declares support for light only. globals.css
 * therefore declares `color-scheme: light dark` and nothing narrows it to a
 * single value at runtime. Break that and the app's Light theme renders
 * half-darkened on a phone in night mode — light palette over an inverted
 * ground. The two settings are a pair; change one and check the other.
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
