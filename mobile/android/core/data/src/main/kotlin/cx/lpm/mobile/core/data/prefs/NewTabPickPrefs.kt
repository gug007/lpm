package cx.lpm.mobile.core.data.prefs

import cx.lpm.mobile.core.model.NewTabPick
import cx.lpm.mobile.core.model.asObject
import cx.lpm.mobile.core.model.string
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * The agent, model, effort and mode last started, app-wide (JSON under `newTab.lastPick`, iOS
 * `NewTabPick.load`): the New Tab sheet and Start on an issue both begin from it.
 */
fun AppPreferences.newTabPick(): NewTabPick {
    val raw = string(PreferenceKeys.NEW_TAB_LAST_PICK) ?: return NewTabPick()
    val o = runCatching { Json.parseToJsonElement(raw) }.getOrNull().asObject()
        ?: return NewTabPick()
    val agent = o.string("agent") ?: return NewTabPick()
    val model = o.string("model") ?: return NewTabPick()
    val effort = o.string("effort") ?: return NewTabPick()
    // A pick saved before there were modes has none.
    return NewTabPick(agent, model, effort, o.string("mode").orEmpty())
}

fun AppPreferences.saveNewTabPick(pick: NewTabPick) {
    val json = buildJsonObject {
        put("agent", pick.agent)
        put("model", pick.model)
        put("effort", pick.effort)
        put("mode", pick.mode)
    }
    setString(PreferenceKeys.NEW_TAB_LAST_PICK, json.toString())
}
