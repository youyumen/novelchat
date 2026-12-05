package com.youyumen.workbench;

import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * 版本更新（计划 6）：把新 apk 下到缓存目录（报进度，核对大小和 sha256），再交给系统的安装界面。
 * 安卓会核对新 apk 的签名和已经装的一样，不一样就装不上。
 */
@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {

    private static final int REPORT_EVERY_MS = 200;

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        // JS 传来的数字可能是 Integer 也可能是 Long，getLong 只认 Long，所以用 optLong
        long size = call.getData().optLong("size", -1L);
        String sha256 = call.getString("sha256");
        if (url == null) {
            call.reject("没有下载地址");
            return;
        }
        new Thread(() -> {
            File dir = new File(getContext().getCacheDir(), "updates");
            File file = new File(dir, "update.apk");
            try {
                deleteChildren(dir);
                if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("建不了缓存目录");
                HttpURLConnection conn = open(url);
                long length = conn.getContentLengthLong();
                long total = length > 0 ? length : size;
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long received = 0;
                long lastReport = 0;
                try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(file)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                        digest.update(buf, 0, n);
                        received += n;
                        long now = System.currentTimeMillis();
                        if (now - lastReport > REPORT_EVERY_MS) {
                            lastReport = now;
                            report(received, total);
                        }
                    }
                } finally {
                    conn.disconnect();
                }
                report(received, total);
                if (size > 0 && received != size) throw new Exception("大小不对：" + received + " / " + size);
                if (sha256 != null && !sha256.equalsIgnoreCase(hex(digest.digest()))) throw new Exception("校验值不对");
                JSObject ret = new JSObject();
                ret.put("path", file.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception e) {
                file.delete();
                call.reject(String.valueOf(e.getMessage()));
            }
        }).start();
    }

    private void report(long received, long total) {
        JSObject p = new JSObject();
        p.put("received", received);
        p.put("total", total);
        notifyListeners("progress", p);
    }

    /** GitHub 的下载地址会跳到另一个域名：自己跟着跳，最多 5 次 */
    private HttpURLConnection open(String url) throws Exception {
        for (int i = 0; i < 5; i++) {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setInstanceFollowRedirects(false);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String location = c.getHeaderField("Location");
                c.disconnect();
                if (location == null) throw new Exception("跳转没有地址");
                url = new URL(new URL(url), location).toString();
                continue;
            }
            if (code != 200) {
                c.disconnect();
                throw new Exception("HTTP " + code);
            }
            return c;
        }
        throw new Exception("跳转太多次");
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("value", getContext().getPackageManager().canRequestPackageInstalls());
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void install(PluginCall call) {
        String path = call.getString("path");
        File file = path == null ? null : new File(path);
        if (file == null || !file.exists()) {
            call.reject("安装包不见了");
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    private static void deleteChildren(File dir) {
        File[] files = dir.listFiles();
        if (files != null) for (File f : files) f.delete();
    }

    private static String hex(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
