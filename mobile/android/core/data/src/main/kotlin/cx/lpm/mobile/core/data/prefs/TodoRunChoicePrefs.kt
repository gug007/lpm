package cx.lpm.mobile.core.data.prefs

import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.stringPreferencesKey

/**
 * The agent and place a to-do ran with last, kept on this phone, so the next one starts
 * from them (iOS `TodoRunChoice`). An open tab has to be picked each time, so after one
 * it's a new tab again.
 */
data class TodoRunChoice(val agent: String = "", val place: String = places.first()) {
    companion object {
        /** Where a to-do can run, besides a tab that's open. */
        val places = listOf("here", "copy", "worktree")

        fun of(kept: Preferences): TodoRunChoice = TodoRunChoice(
            agent = kept[stringPreferencesKey(PreferenceKeys.TODOS_LAST_AGENT)].orEmpty(),
            place = kept[stringPreferencesKey(PreferenceKeys.TODOS_LAST_PLACE)]
                ?.takeIf { it in places } ?: places.first()
        )
    }
}

fun AppPreferences.saveTodoRunChoice(agent: String, place: String) {
    setString(PreferenceKeys.TODOS_LAST_AGENT, agent)
    setString(PreferenceKeys.TODOS_LAST_PLACE, place)
}
