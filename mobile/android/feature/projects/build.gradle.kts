plugins {
    alias(libs.plugins.lpm.android.feature)
}

dependencies {
    implementation(projects.core.ui)
    implementation(libs.zxing.core)

    testImplementation(projects.core.testing)
}
