package cx.lpm.mobile.feature.git.pr

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import javax.inject.Inject

/**
 * The projects whose last pull request from this phone was opened as a draft, where the next
 * one starts on the same choice (iOS `PrAsDraft`).
 */
class PrAsDraft @Inject constructor(private val prefs: AppPreferences) {
    /** [mac] is the computer the project is on: two can have one of the same name. */
    fun on(mac: String?, project: String): Boolean = place(mac, project) in kept()

    fun remember(mac: String?, project: String, draft: Boolean) {
        if (draft == on(mac, project)) return
        val place = place(mac, project)
        val now = if (draft) kept() + (place to DRAFT) else kept() - place
        prefs.setStringMap(PreferenceKeys.PR_AS_DRAFT, now)
    }

    private fun kept(): Map<String, String> = prefs.stringMap(PreferenceKeys.PR_AS_DRAFT)

    private fun place(mac: String?, project: String) = "${mac.orEmpty()}\n$project"

    private companion object {
        const val DRAFT = "draft"
    }
}
