package ke.sema.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;

public class MainActivity extends Activity {

    private static final String DEFAULT_URL = "https://work-1-ogrrfdgpuoirzuhf.prod-runtime.all-hands.dev/";
    private static final String PREFS = "sema";
    private static final String KEY_URL = "workspace_url";

    private WebView web;
    private String baseUrl;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        baseUrl = prefs().getString(KEY_URL, DEFAULT_URL);
        setContentView(buildBrowser());
        web.loadUrl(baseUrl);
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private View buildBrowser() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#F7F4EE"));

        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        CookieManager.getInstance().setAcceptCookie(true);
        web.setBackgroundColor(Color.parseColor("#F7F4EE"));

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url.startsWith("http")) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    showOffline();
                }
            }
        });

        root.addView(web, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.MATCH_PARENT,
                1f));
        return root;
    }

    private void showOffline() {
        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        builder.setTitle("Can't reach your workspace");
        builder.setMessage("Check the URL or your connection, then try again.");
        final EditText input = new EditText(this);
        input.setHint("Workspace URL");
        input.setText(baseUrl);
        builder.setView(input);
        builder.setPositiveButton("Open", (dialog, which) -> {
            String url = input.getText().toString().trim();
            if (url.isEmpty()) {
                return;
            }
            if (!url.startsWith("http")) {
                url = "https://" + url;
            }
            if (!url.endsWith("/")) {
                url = url + "/";
            }
            baseUrl = url;
            prefs().edit().putString(KEY_URL, url).apply();
            web.loadUrl(url);
        });
        builder.setNegativeButton("Cancel", null);
        builder.show();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
