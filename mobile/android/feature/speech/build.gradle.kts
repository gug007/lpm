plugins {
    alias(libs.plugins.lpm.android.feature)
}

dependencies {
    implementation(projects.core.ui)
    implementation(libs.androidx.lifecycle.process)
    testImplementation(projects.core.testing)
}
