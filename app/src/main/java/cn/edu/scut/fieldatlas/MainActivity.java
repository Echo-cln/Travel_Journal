package cn.edu.scut.fieldatlas;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.net.URLEncoder;
import android.content.Intent;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.net.Uri;
import android.provider.MediaStore;
import android.graphics.Bitmap;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Hosts the bundled interface and exposes only location and weather operations. */
public class MainActivity extends Activity {
    private WebView web;
    private final ExecutorService network = Executors.newFixedThreadPool(2);
    private final Handler main = new Handler(Looper.getMainLooper());
    private LocationManager manager;
    private LocationListener listener;
    private Runnable timeout;
    private int locationRequest;
    private JournalStore journal;
    private ValueCallback<Uri[]> fileCallback;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(250, 249, 245));
        getWindow().setNavigationBarColor(Color.rgb(250, 249, 245));
        getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        manager = (LocationManager) getSystemService(LOCATION_SERVICE);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setUserAgentString("TravelJournal-Android-Lab/2.0 " + web.getSettings().getUserAgentString());
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowContentAccess(true);
        web.getSettings().setAllowFileAccess(true);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // External links open outside the bridge-enabled WebView.
                if (request.isForMainFrame() && !"file:///android_asset/index.html".equals(request.getUrl().toString())) {
                    try { if ("https".equals(request.getUrl().getScheme())) startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); }
                    catch (Exception ignored) { }
                    return true;
                }
                return false;
            }
        });
        journal = new JournalStore(this);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.setType("image/*");
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(intent, 21);
                    return true;
                } catch (Exception e) {
                    fileCallback.onReceiveValue(null);
                    fileCallback = null;
                    return true;
                }
            }
        });
        web.addJavascriptInterface(new Bridge(), "FieldBridge");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    private void callback(String name, String value) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript("window." + name + "(" + JSONObject.quote(value) + ")", null);
        });
    }

    /** Coordinates are validated before constructing a fixed-host HTTPS request. */
    public final class Bridge {
        @JavascriptInterface public void weather(double lat, double lon, int requestId) {
            if (!Double.isFinite(lat) || !Double.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) return;
            network.execute(() -> {
                HttpURLConnection connection = null;
                JSONObject result = new JSONObject();
                try {
                    String address = "https://api.open-meteo.com/v1/forecast?latitude=" + lat
                            + "&longitude=" + lon
                            + "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,apparent_temperature"
                            + "&hourly=temperature_2m,weather_code,precipitation_probability"
                            + "&daily=temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset&timezone=auto&forecast_days=7";
                    connection = (HttpURLConnection) new URL(address).openConnection();
                    connection.setConnectTimeout(12000);
                    connection.setReadTimeout(12000);
                    connection.setRequestProperty("User-Agent", "TravelJournal-Android-Lab/2.0");
                    if (connection.getResponseCode() != 200) throw new java.io.IOException("HTTP error");
                    StringBuilder body = new StringBuilder();
                    try (BufferedReader reader = new BufferedReader(new InputStreamReader(connection.getInputStream(), "UTF-8"))) {
                        String line;
                        while ((line = reader.readLine()) != null) body.append(line);
                    }
                    result.put("data", new JSONObject(body.toString()));
                } catch (Exception error) {
                    try { result.put("error", "天气服务暂时不可用，请检查网络后重试"); } catch (Exception ignored) { }
                } finally {
                    if (connection != null) connection.disconnect();
                }
                try { result.put("id", requestId); } catch (Exception ignored) { }
                callback("onWeather", result.toString());
            });
        }

        // Search is submitted explicitly, so typing does not send network requests.
        @JavascriptInterface public void search(String query, int requestId) {
            if (query == null || query.trim().length() < 2 || query.length() > 120) return;
            network.execute(() -> {
                JSONObject result = new JSONObject();
                HttpURLConnection c = null;
                try {
                    String address = "https://geocoding-api.open-meteo.com/v1/search?name="
                            + URLEncoder.encode(query.trim(), "UTF-8") + "&count=10&language=zh&format=json";
                    c = (HttpURLConnection) new URL(address).openConnection();
                    c.setConnectTimeout(10000); c.setReadTimeout(10000);
                    c.setRequestProperty("User-Agent", "TravelJournal-Android-Lab/2.0");
                    if (c.getResponseCode() != 200) throw new java.io.IOException("HTTP error");
                    StringBuilder body = new StringBuilder();
                    try (BufferedReader reader = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                        String line; while ((line = reader.readLine()) != null) body.append(line);
                    }
                    result.put("data", new JSONObject(body.toString()));
                } catch (Exception e) {
                    try { result.put("error", "地点搜索失败，请检查网络或手动选点"); } catch (Exception ignored) {}
                } finally { if(c != null) c.disconnect(); }
                try { result.put("id", requestId); } catch (Exception ignored) {}
                callback("onSearch", result.toString());
            });
        }
        @JavascriptInterface public String journalLoad() { return journal.load(); }
        @JavascriptInterface public boolean journalSave(String json) { return journal.save(json); }

        @JavascriptInterface public void takePhoto() {
            runOnUiThread(() -> {
                try { startActivityForResult(new Intent(MediaStore.ACTION_IMAGE_CAPTURE), 22); }
                catch (Exception e) { callback("onCameraPhoto", ""); }
            });
        }

        @JavascriptInterface public void locate() {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED
                        && checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION}, 7);
                } else startLocation();
            });
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == 7) {
            if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) startLocation();
            else callback("onLocationError", "定位权限未授予，可手动选择地图位置");
        }
    }

    private void stopLocation() {
        // Invalidate queued provider callbacks as well as unregistering the listener.
        locationRequest++;
        if (listener != null) {
            try { manager.removeUpdates(listener); } catch (SecurityException ignored) { }
            listener = null;
        }
        if (timeout != null) main.removeCallbacks(timeout);
        timeout = null;
    }

    private void startLocation() {
        stopLocation();
        int id = ++locationRequest;
        listener = new LocationListener() {
            @Override public void onLocationChanged(Location location) {
                if (id != locationRequest) return;
                stopLocation();
                callback("onLocation", location.getLatitude() + "," + location.getLongitude() + "," + location.getAccuracy());
            }
            @Override public void onStatusChanged(String p, int s, Bundle e) { }
            @Override public void onProviderEnabled(String p) { }
            @Override public void onProviderDisabled(String p) { }
        };
        boolean active = false;
        for (String provider : new String[]{LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER}) {
            try {
                if (manager.isProviderEnabled(provider)) {
                    manager.requestLocationUpdates(provider, 0, 0, listener, Looper.getMainLooper());
                    active = true;
                }
            } catch (Exception ignored) { }
        }
        if (!active) {
            stopLocation();
            callback("onLocationError", "定位服务未开启，请检查系统定位设置");
            return;
        }
        timeout = () -> {
            stopLocation();
            callback("onLocationError", "定位超时，请到开阔区域重试或手动选点");
        };
        main.postDelayed(timeout, 20000);
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == 22) {
            String encoded = "";
            if (resultCode == RESULT_OK && data != null && data.getExtras() != null) {
                Object value = data.getExtras().get("data");
                if (value instanceof Bitmap) {
                    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                    ((Bitmap)value).compress(Bitmap.CompressFormat.JPEG, 65, bytes);
                    encoded = "data:image/jpeg;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
                }
            }
            callback("onCameraPhoto", encoded);
        }
        if (requestCode == 21 && fileCallback != null) {
            Uri[] uris = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = Math.min(6, data.getClipData().getItemCount());
                    uris = new Uri[n];
                    for (int i = 0; i < n; i++) uris[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) uris = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(uris);
            fileCallback = null;
        }
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.handleBack && handleBack()", result -> {
            if (!"true".equals(result)) super.onBackPressed();
        });
    }

    @Override protected void onDestroy() {
        stopLocation();
        network.shutdownNow();
        if (fileCallback != null) { fileCallback.onReceiveValue(null); fileCallback = null; }
        if (journal != null) journal.close();
        if (web != null) { web.removeJavascriptInterface("FieldBridge"); web.destroy(); web = null; }
        super.onDestroy();
    }
}
