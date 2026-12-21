plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// versionName comes from the Go server (appVersion), passed by CI: -PritmVersion=1.8.6
val ver = (project.findProperty("ritmVersion") as String?) ?: "0.0.0"
val code = ver.split(".").let { p -> (p.getOrNull(0)?.toIntOrNull() ?: 0) * 10000 + (p.getOrNull(1)?.toIntOrNull() ?: 0) * 100 + (p.getOrNull(2)?.toIntOrNull() ?: 0) }

android {
    namespace = "ru.ritm.planner"
    compileSdk = 34
    defaultConfig {
        applicationId = "ru.ritm.planner"
        minSdk = 24
        targetSdk = 34
        versionCode = maxOf(code, 1)
        versionName = ver
    }
    signingConfigs {
        create("ritm") {
            storeFile = file("../ritm-release.jks")
            storePassword = "ritm-planner"
            keyAlias = "ritm"
            keyPassword = "ritm-planner"
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("ritm")
        }
    }
    packaging {
        // the Go server is shipped as libritm.so and started from the native library folder, so it has to be unpacked
        jniLibs { useLegacyPackaging = true }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
}
