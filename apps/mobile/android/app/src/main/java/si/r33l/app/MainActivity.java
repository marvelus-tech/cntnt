package si.r33l.app;

import android.graphics.Color;
import android.view.View;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

  private static final String PAGE_BG = "#F2F0EB";

  @Override
  public void onStart() {
    super.onStart();
    configureWebViewOverscroll();
  }

  private void configureWebViewOverscroll() {
    Bridge bridge = getBridge();
    if (bridge == null) {
      return;
    }
    WebView webView = bridge.getWebView();
    if (webView == null) {
      return;
    }
    webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
    webView.setBackgroundColor(Color.parseColor(PAGE_BG));
  }
}