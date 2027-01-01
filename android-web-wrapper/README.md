# KYZ WiFi Manager — WebView APK wrapper

This is a small Android application that packages the configured HTTPS KYZ dashboard in an Android WebView.

## Important distinction

This APK is a **website wrapper**. It does not scan the home LAN, poll the FiberHome router, implement Android foreground monitoring, or redeem agent pairing codes. Those capabilities require a separate native Android Local Agent and verified router adapter. Do not label this wrapper as the WiFi-monitoring Agent.

## Build locally

Requires JDK 17, Android SDK platform 35/build tools, and Gradle 8.9.

```bash
gradle :app:assembleDebug \
  -PappLabel="KYZ WiFi Manager" \
  -PsiteUrl="https://kyz-wifi-router.vercel.app" \
  -PapplicationId="com.kyz.wifimanager" \
  -PversionName="1.0.0"
```

APK output:

`app/build/outputs/apk/debug/app-debug.apk`

## Build from the website

The Next.js dashboard calls a protected server route that dispatches `.github/workflows/build-web-apk.yml`. Configure `GITHUB_ACTIONS_TOKEN` in Vercel with access to dispatch repository workflows. The workflow builds this Android project and publishes `kyz-wifi-manager.apk` as a GitHub Release asset.
