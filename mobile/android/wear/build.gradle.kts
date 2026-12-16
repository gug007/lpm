plugins {
    alias(libs.plugins.lpm.android.application)
    alias(libs.plugins.lpm.android.compose)
    alias(libs.plugins.lpm.hilt)
    alias(libs.plugins.kotlin.serialization)
}

// The Play upload key, as the phone app reads it (app/build.gradle.kts): the watch app
// shares the phone's package and must be signed with the same key.
val uploadKey = listOf("StoreFile", "StorePassword", "KeyAlias", "KeyPassword")
    .associateWith { providers.gradleProperty("lpmUpload$it").orNull }
    .takeIf { key -> key.values.all { it != null } }
    ?.mapValues { it.value!! }

android {
    namespace = "cx.lpm.mobile.wear"

    signingConfigs {
        uploadKey?.let { key ->
            create("upload") {
                storeFile = file(key.getValue("StoreFile"))
                storePassword = key.getValue("StorePassword")
                keyAlias = key.getValue("KeyAlias")
                keyPassword = key.getValue("KeyPassword")
            }
        }
    }

    defaultConfig {
        // The phone's package, so the Data Layer pairs the two apps.
        applicationId = "cx.lpm.mobile"
        minSdk = 30
        // Its own Play track: a watch build's code is the phone's with 1 in front.
        versionCode = 1_000_014
        versionName = "1.107"
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("upload")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
    }
}

val hasUploadKey = uploadKey != null
tasks.matching { it.name == "bundleRelease" }.configureEach {
    val signed = hasUploadKey
    doFirst {
        check(signed) { "The Play upload key isn't set: see app/build.gradle.kts" }
    }
}

dependencies {
    implementation(projects.core.watch)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.hilt.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.navigation3)
    implementation(libs.androidx.navigation3.runtime)
    implementation(libs.androidx.navigation3.ui)
    implementation(libs.androidx.wear)
    implementation(libs.androidx.wear.compose.foundation)
    implementation(libs.androidx.wear.compose.material3)
    implementation(libs.androidx.wear.compose.navigation3)
    implementation(libs.androidx.wear.input)
    implementation(libs.androidx.wear.tiles)
    implementation(libs.androidx.wear.protolayout)
    implementation(libs.androidx.wear.protolayout.material3)
    implementation(libs.androidx.wear.watchface.complications.data.source.ktx)
    implementation(libs.kotlinx.coroutines.play.services)
    implementation(libs.play.services.wearable)
    debugImplementation(libs.androidx.wear.compose.ui.tooling)
}
