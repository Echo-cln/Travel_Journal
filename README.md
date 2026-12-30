# 行野 · Travel Journal

华南理工大学移动应用开发（Android）实验五 LBS 编程。以地图与天气查询为首页核心，同时提供本地旅行足迹手账。采用用户给定的春日六色（#C38FAD、#E9C6CE、#C7D7E7、#93BAD9、#9BB27B、#CFC987）。

## 运行

- Android Studio、JDK 17、Android SDK 35，最低 API 26。
- 打开仓库根目录，Gradle 同步后运行 app。Windows 可执行 `gradlew.bat :app:assembleDebug`，Linux/macOS 执行 `./gradlew :app:assembleDebug`。
- APK 路径 `app/build/outputs/apk/debug/app-debug.apk`。
- 地图、地点搜索与天气依赖设备网络。无需在源码中写入 API Key。

## 功能与技术

- OpenStreetMap 在线瓦片，拖动、缩放、点击反算经纬度、失败重试及版权署名。
- Android LocationManager，权限申请、定位超时、坐标及精度。
- Open-Meteo 实时天气、逐小时及七日天气、日出日落、体感温度，异常提示与最近查询缓存。
- Open-Meteo Geocoding 城市/邮编搜索、常用景点、手动选点。暂不保证任意街道及 POI 名称的搜索覆盖。
- 收藏地点、本地足迹地图、日期顺序手账、标签筛选、SQLite 持久化、系统相册与相机缩略图。
- 每次到访记录独立保存，最多 4 张经过压缩的照片。用户可增删改记录；所有用户数据保持在设备内。
- 原工程采用 Java + WebView，继续沿用，并使用 Android SQLiteOpenHelper 实现持久化。本地记录可离线查看，在线地图底图及实时查询需要网络。

## 验证

`node tests/smoke.cjs` 运行逻辑测试（模拟 DOM 与接口响应）。GitHub Actions 负责 Android 构建和设备截图。实际测试结果及老师任务对应表见 [验收文档](docs/acceptance.md)。未执行的设备测试不视为已经通过。

## 第三方接口及许可

地图 © OpenStreetMap contributors，https://www.openstreetmap.org/copyright ，在线瓦片使用规范 https://operations.osmfoundation.org/policies/tiles/ 。不批量下载瓦片。天气及地理编码来自 Open-Meteo，https://open-meteo.com/en/docs 、https://open-meteo.com/en/docs/geocoding-api ，地理编码数据来自 GeoNames，天气数据 CC BY 4.0。

## 项目结构

`MainActivity.java` 负责定位、权限、天气和搜索 HTTPS 请求、照片选择、相机；`JournalStore.java` 负责 SQLite；`app/src/main/assets` 提供交互界面及地图、天气、手账逻辑。
