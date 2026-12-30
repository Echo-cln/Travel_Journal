# 开发状态

本仓库当前为原“行野地图”源码基线，使用 Java + WebView。旅行足迹、照片手账及新配色尚待开发；下文记录的是旧版本功能与历史验证范围，并非本次完成情况。

# 行野地图 Field Atlas

华南理工大学《移动应用开发 - Android》LBS 编程实验。项目使用 Java Activity 承载本地 WebView 页面，地图交互由 Web Mercator 瓦片坐标换算实现。Android LocationManager 提供位置，Open-Meteo 提供天气与三日预报，地点收藏保存在 WebView 的本地存储中。

## 环境与运行

- Android Studio，JDK 17，Android SDK Platform 35，Build Tools 35.0.0。
- Android 8.0（API 26）及以上设备，需联网。地图与天气服务均无需在本项目中填写 Key。
- 解压源码后，用 Android Studio 打开 FieldAtlas 目录，等待 Gradle 同步，选择设备运行 app。
- Windows PowerShell 中可执行 .\gradlew.bat :app:assembleDebug。生成的 APK 位于 app\build\outputs\apk\debug\app-debug.apk。
- 首次同步需要联网下载 Gradle 和 Android Gradle Plugin。设备需要能访问 tile.openstreetmap.org 和 api.open-meteo.com。

## 操作

1. 打开应用，默认展示华南理工大学五山附近的地图和天气。
2. 拖动地图浏览，点击地图选择坐标。使用加减按钮调整缩放等级。
3. 点击“地点列表”选择广州示例地点，或者点击“定位”并授权系统位置权限。
4. 天气卡显示温度、天气状况、湿度、风速和预报时刻。点击刷新按钮重新请求。
5. 点击“预报”查看所选地点的三日天气。点击星标后，在“收藏”页查看或删除地点。
6. 拒绝定位权限时仍可手动选点。网络失败时页面提示底图或天气服务不可用。

## 验收截图建议

在 Android Studio 运行后，使用设备截图功能保存以下画面，再按需要替换报告内标注为浏览器预览的界面图。

- 地图与天气页，显示地图、定位点、天气卡及地图署名。
- 点击地点列表并选择广州塔后的页面。
- 点击定位并允许权限后的页面，截图中确认显示“当前位置”。
- 三日预报页及收藏页。

## 数据与许可

地图数据 © OpenStreetMap contributors，版权说明 https://www.openstreetmap.org/copyright ，地图纠错 https://www.openstreetmap.org/fixthemap 。应用使用在线瓦片，遵循 https://operations.osmfoundation.org/policies/tiles/ ，不进行批量下载。

天气数据来自 Open-Meteo https://open-meteo.com/ ，文档 https://open-meteo.com/en/docs ，数据许可 https://open-meteo.com/en/license （CC BY 4.0）。预报时刻由 API 返回，气温显示经过四舍五入。预置地点坐标仅用于示例。

## 工程结构

- app/src/main/java/.../MainActivity.java：WebView、权限、定位、天气 HTTPS 请求。
- app/src/main/assets/index.html：页面结构。
- app/src/main/assets/style.css：界面样式。
- app/src/main/assets/app.js：地图投影、瓦片渲染、选择地点、预报与收藏。
- app/src/main/AndroidManifest.xml：权限和启动配置。

## 验证范围

源码已通过 Android SDK 工具链的 Java 编译、DEX 转换、资源打包与 APK 签名验证。页面通过 Chromium 进行交互检查，实际访问了地图瓦片和天气接口。当前环境没有 Android 设备或模拟器，系统定位权限、WebView 桥接及设备网络需在 Android 上验证。报告中的预览图来自同一套页面的 Chromium 渲染。

## 配色

采用 02 蓝莓蜜桃主题。主色 #6886C5，天气卡 #40598E 至 #526DA8，粉色 #FFACB7，暖黄 #FFE0AC，背景 #F9F9F9。
