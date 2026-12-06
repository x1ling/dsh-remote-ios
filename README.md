# DSH Remote · iOS 客户端

手机远程操控 Windows 桌面的 iOS 原生 App（Expo / React Native）。
连接桌面控制服务（`companion.mjs`，默认 `8810`）：配对 → 截屏 → 点按鼠标 → 列目录/读/写文件。

## 功能
- 首次输入电脑地址（如 `http://192.168.2.8:8810`）+ 一次性配对码换取 token，本地保存，之后自动用。
- 屏幕页：每 2 秒拉一张截图；点画面 = 在该处单击鼠标。
- 文件页：列目录、进目录、读文件、编辑并保存。

## 构建
推送到 GitHub 后由 `.github/workflows/ios-unsigned.yml` 在 macOS 上打 unsigned IPA（Artifact：`DSHRemote-ipa`），再用 SideStore 安装。

## 说明
- iOS 需允许本地网络访问（已配置 `NSLocalNetworkUsageDescription`）；明文 http 已通过 ATS 例外允许。
- 桌面控制服务需放行 8810 入站（见 desktop/allow-lan.bat）。
