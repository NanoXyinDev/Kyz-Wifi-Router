plugins {
    id("com.android.application")
}

fun gradleValue(name: String, fallback: String): String =
    (providers.gradleProperty(name).orNull ?: fallback).trim()

fun javaString(value: String): String = "\"" + value
    .replace("\\", "\\\\")
    .replace("\"", "\\\"") + "\""

val appLabel = gradleValue("appLabel", "KYZ WiFi Manager")
val siteUrl = gradleValue("siteUrl", "https://kyz-wifi-router.vercel.app")
val requestedApplicationId = gradleValue("applicationId", "com.kyz.wifimanager")
val appVersion = gradleValue("versionName", "1.0.0")
val appVersionCode = gradleValue("versionCode", "1").toInt()

android {
    namespace = "com.kyz.wifimanager"
    compileSdk = 35

    defaultConfig {
        applicationId = requestedApplicationId
        minSdk = 24
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersion
        manifestPlaceholders["appLabel"] = appLabel
        buildConfigField("String", "SITE_URL", javaString(siteUrl))
        buildConfigField("String", "APP_LABEL", javaString(appLabel))
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
