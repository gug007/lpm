package cx.lpm.mobile.feature.projects.newtab

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.prefs.newTabPick
import cx.lpm.mobile.core.data.prefs.saveNewTabPick
import cx.lpm.mobile.core.model.NewTabPick
import javax.inject.Inject

/**
 * The New Tab sheet's memory, app-wide, as iOS keeps it: what it last started (iOS
 * `NewTabLastOption`, under `newTab.lastOption`) and a bare agent's model, effort and
 * mode (JSON under `newTab.lastPick`).
 */
class NewTabPickMemory @Inject constructor(private val prefs: AppPreferences) {
    fun load(): NewTabPick = prefs.newTabPick()

    fun save(pick: NewTabPick) = prefs.saveNewTabPick(pick)

    /** An option's id, or [TERMINAL]. Before this was kept, the last agent picked stood for it. */
    fun loadOption(): String = prefs.string(PreferenceKeys.NEW_TAB_LAST_OPTION)
        ?: load().agent.ifEmpty { TERMINAL }

    fun saveOption(id: String) = prefs.setString(PreferenceKeys.NEW_TAB_LAST_OPTION, id)

    companion object {
        const val TERMINAL = "terminal"
    }
}
