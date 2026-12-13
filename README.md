# 工作台（NovelChat）

把 txt、epub 小说变成微信群聊的样子来读：书里的人物进群、一条条发消息，旁白也是群里的一个成员。别人路过瞥一眼，看到的是你在刷群聊。

> 第一版还在开发中，还在真机上检查。安卓 apk 在 [Releases](https://github.com/youyumen/novelchat/releases) 里下载。

## 能做什么

- **导入**：首页右上角 ⊕ → 发起群聊 → 选一个 txt 或 epub。
  - txt 自动认编码（UTF-8、GBK、Big5、UTF-16），最大 20MB；epub 最大 100MB，加了防复制保护的读不了。
  - 自动切章节：epub 按书里的目录，txt 按章节标题；没有章节标题的，按 5000 字分段。
  - epub 的插图由小助手发进群，点开能放大。
  - 群名默认从一批普通群名里随机挑，可以改。
- **识别**：交给 AI，用你自己的 Key。
  - 默认 DeepSeek，任何 OpenAI 兼容的接口都能用。
  - AI 分出对白和旁白，认出是谁说的，把同一个人的不同叫法合并。
  - 程序会检查 AI 的结果：只允许小改原文（删提示语、挪动作、拆长段），不许加字、换字。
- **阅读**：
  - 消息一条条发进群里。速度分 13 档，从 8 秒一条到 0.5 秒一条，还有"立刻"（生成好就全部发出来）。
  - 在输入框打"@"，弹出能用的指令：继续（马上要后面的）、快点、慢点、停、从第几章开始，选一个填进输入框再发。指令都带"@所有人"，不带的当作你的感想；快点、慢点以后小助手会回现在的速度。
  - 想停一下：点开输入框打字时先停着；选"停"一直停着，选"继续"接着发；双击头像拍一拍也能停下或接着发。
  - 换头像：单击群里的头像（或聊天信息里点成员）→ 点大头像 → 右上角 ··· → 从手机相册选择，裁好点确定。人物、小助手和你自己（我 → 点头像那一块）都能换，··· 里还能换回上一张。
  - 章节之间是一条分隔条，显示这一章发进群的时间，点一下显示章节名。
  - 自动记住读到哪儿。
  - 跳章：群里右上角 ··· → 查找聊天记录 → 文件 → 章节列表，点一章就跳过去；或者发"@所有人 第 30 章"（第几章按章节列表数，"开头"不算）。
  - 退出群聊 = 删除这本书。
- **离线**：边读边提前处理你读到的那一章和后面 10 章。生成好的消息存在手机里，断网照样能读。
- **伪装**：
  - 桌面上叫"工作台"，图标是普通的四宫格。
  - 界面照着安卓微信 8 做，首屏看不到"小说""导入"这类字。

## 隐私

- 书、阅读进度、AI Key 都只存在你自己的手机里。没有服务器，也没有账号。
- 识别时，正文会分批发给你填的 AI 接口（比如 DeepSeek），按那家的收费和隐私政策来。
- 打开"关于工作台"时会去 GitHub 查有没有新版本，只是读发布列表，不发你的任何数据。
- 安卓 App 只申请两个权限：联网，和安装应用（版本更新时把下好的新版本交给系统安装）。

## 安装和使用

1. 装 apk：安卓 8.0 及以上。手机可能会提示"风险应用"或要求允许安装外部来的 App，按提示允许就行。
2. 填 Key：我 → 服务 → 钱包 → 银行卡 → 添加银行卡，卡号填 Key，地址和模型默认是 DeepSeek 的，用别家就改掉。点下一步会先测一次连接，连上了才加好。
3. 导入：首页右上角 ⊕ → 发起群聊 → 选 txt 或 epub。

**更新**：我 → 设置 → 关于工作台 → 版本更新，有新版本就能在 App 里下载、安装（1.0.0 起才有这个功能）。第一次安装时系统会要求允许"工作台"安装应用。

**手动更新时直接覆盖安装，不要先卸载。** 卸载会清空手机里的书和阅读进度。

## 从源码构建

需要：Node.js 22、JDK 21、Android SDK（platform 36、build-tools 35）。

```bash
npm install
npm run dev          # 在浏览器里看界面：http://localhost:5173
npm test             # 测试
npm run typecheck    # 类型检查
npm run android:sync # 打包网页，同步进安卓工程
npm run android:apk  # 打正式 apk（要签名配置，见下面）
```

正式 apk 打出来在 `android/app/build/outputs/apk/release/app-release.apk`。

**发布新版本**（仓库主人用）：先装好 GitHub 命令行并登录（`winget install --id GitHub.cli`，`gh auth login`），然后在 main 上运行

```bash
npm run release -- patch "第一条更新说明" "第二条更新说明"   # patch 也可以是 minor / major
```

它会跑测试、改版本号（只写在 `package.json`）、打正式 apk、提交、打标签、推送，再在 GitHub 上建发布、传 apk。App 里的"版本更新"就是从这里查的。

**签名**：在 `android/keystore.properties`（不进仓库）里写好签名文件：

```properties
storeFile=签名文件 .jks 的绝对路径
storePassword=……
keyAlias=……
keyPassword=……
```

- 没有这个文件，打出来的正式包没有签名，装不上。只想自己试的话，可以打调试包：`android\gradlew.bat -p android assembleDebug`。
- 签名文件一定要备份。换了签名，就不能覆盖安装以前的版本了。

**国内网络**：Gradle 本身和 Maven 依赖都先从腾讯云镜像下载（`android/gradle/wrapper/gradle-wrapper.properties`、`android/settings.gradle`）。Gradle 安装包会核对官方的 SHA-256。

## 代码结构

| 目录 | 内容 |
| --- | --- |
| `src/core/` | 纯函数：导入和切章、AI 的请求格式和结果检查、阅读速度和分隔条的时间、版本号和发布列表 |
| `src/db/` | 本机数据库（IndexedDB，用 Dexie） |
| `src/engine/` | 提前处理的队列、按速度发消息的阅读引擎（不依赖 Vue） |
| `src/stores/` | Pinia store，把引擎接到页面上 |
| `src/skins/wechat/` | 微信样子的页面和组件 |
| `src/platform/` | 和平台有关的部分（Capacitor）：AI 请求、返回键、前后台、选文件、查新版本、下载安装 |
| `android/` | Capacitor 生成的安卓工程；`ApkInstallerPlugin.java` 是自己写的下载安装插件 |
| `scripts/try-chapter.ts` | 用真实 AI 试跑一章，看识别效果（Key 写在 `.env.local`，格式见 `.env.example`） |
| `scripts/release.ts` | 发布新版本（`npm run release`） |

技术栈：Vue 3、TypeScript、Vite、Pinia、Dexie、Capacitor 8、Vitest。

## 声明

- 这个项目和腾讯、微信没有任何关系，界面只是模仿。"微信"是腾讯公司的商标。
- 不提供任何小说资源。请只导入你有权阅读的文件。
