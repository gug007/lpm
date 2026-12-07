package cx.lpm.mobile.feature.terminal.keys

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.model.KeyBarKey
import cx.lpm.mobile.core.model.KeyBarPrefs
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map

/** The key bar as the reader set it up (Edit Keys): its keys in order and a chat's replies. */
data class KeyBarSetup(
    val keys: List<KeyBarKey> = KeyBarPrefs.DefaultKeys,
    val replies: List<String> = KeyBarPrefs.DefaultReplies,
    /** Either was edited, so Reset to Default has something to undo. */
    val edited: Boolean = false
)

internal val AppPreferences.keyBarSetup: KeyBarSetup
    get() = keyBarSetup(
        string(PreferenceKeys.TERMINAL_KEY_BAR),
        string(PreferenceKeys.TERMINAL_CHAT_REPLIES)
    )

private fun keyBarSetup(keys: String?, replies: String?) = KeyBarSetup(
    keys = KeyBarPrefs.keys(keys),
    replies = KeyBarPrefs.replies(replies),
    edited = !keys.isNullOrEmpty() || !replies.isNullOrEmpty()
)

/** Parsed again only when one of its two settings changes, not on every other write. */
internal fun AppPreferences.keyBarSetups(): Flow<KeyBarSetup> = data.map {
    string(PreferenceKeys.TERMINAL_KEY_BAR) to
        string(PreferenceKeys.TERMINAL_CHAT_REPLIES)
}
    .distinctUntilChanged()
    .map { (keys, replies) -> keyBarSetup(keys, replies) }

internal fun AppPreferences.setKeyBarKeys(keys: List<KeyBarKey>) =
    setString(PreferenceKeys.TERMINAL_KEY_BAR, KeyBarPrefs.raw(keys))

internal fun AppPreferences.setChatReplies(replies: List<String>) =
    setString(PreferenceKeys.TERMINAL_CHAT_REPLIES, KeyBarPrefs.rawReplies(replies))
