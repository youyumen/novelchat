package com.youyumen.workbench;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * 备份（计划 10）：把网页传来的内容分段写进缓存目录里的一个文件，再弹出系统的"分享到…"。
 * 计划 12 起备份是 zip：每段是 base64，单独解码后接在文件后面。
 * 文件通过 FileProvider 给别的 App 读（file_paths.xml 里的 cache-path 已经包含缓存目录）。
 * Capacitor 在后台线程调这些方法，写文件不会卡住界面。
 */
@CapacitorPlugin(name = "FileShare")
public class FileSharePlugin extends Plugin {

    private File current;
    /** 分享时说的文件类型 */
    private String currentType = "application/octet-stream";

    @PluginMethod
    public void start(PluginCall call) {
        String name = call.getString("name");
        if (name == null || name.isEmpty() || name.contains("/")) {
            call.reject("文件名不对");
            return;
        }
        File dir = new File(getContext().getCacheDir(), "share");
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        if (!dir.isDirectory() && !dir.mkdirs()) {
            call.reject("建不了缓存目录");
            return;
        }
        File file = new File(dir, name);
        try (OutputStream out = new FileOutputStream(file, false)) {
            current = file;
            currentType = call.getString("type", "application/octet-stream");
            call.resolve();
        } catch (Exception e) {
            current = null;
            call.reject("写不了文件：" + e.getMessage());
        }
    }

    @PluginMethod
    public void appendBase64(PluginCall call) {
        String data = call.getString("data");
        if (current == null || data == null) {
            call.reject("还没开始写文件");
            return;
        }
        try (OutputStream out = new FileOutputStream(current, true)) {
            out.write(Base64.decode(data, Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject("写不了文件：" + e.getMessage());
        }
    }

    @PluginMethod
    public void share(PluginCall call) {
        if (current == null || !current.exists()) {
            call.reject("文件不见了");
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", current);
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType(currentType);
        send.putExtra(Intent.EXTRA_STREAM, uri);
        send.setClipData(ClipData.newRawUri(current.getName(), uri));
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(send, "分享到");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getContext().startActivity(chooser);
        call.resolve();
    }
}
