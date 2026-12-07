package com.youyumen.workbench;

import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 自己写的插件要在 super.onCreate 之前登记（版本更新：下载、安装新 apk；备份：存文件、弹分享面板）
        registerPlugin(ApkInstallerPlugin.class);
        registerPlugin(FileSharePlugin.class);
        super.onCreate(savedInstanceState);
        // 所有安卓版本都"边到边"：状态栏透明、深色图标，网页自己用 env(safe-area-inset-*) 留边（和 Capacitor 9 的做法一样）
        EdgeToEdge.enable(
            this,
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        );
    }
}
