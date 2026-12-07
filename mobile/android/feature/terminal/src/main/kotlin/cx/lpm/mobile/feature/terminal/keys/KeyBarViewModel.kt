package cx.lpm.mobile.feature.terminal.keys

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.model.KeyBarKey
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn

/** The key bar's setup, read by the bar and changed by Edit Keys; kept on the phone. */
@HiltViewModel
class KeyBarViewModel @Inject constructor(private val prefs: AppPreferences) : ViewModel() {
    val uiState: StateFlow<KeyBarSetup> = prefs.keyBarSetups()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), prefs.keyBarSetup)

    private val keys get() = prefs.keyBarSetup.keys
    private val replies get() = prefs.keyBarSetup.replies

    /** A key added goes first, where the bar shows it without a scroll. */
    fun add(key: KeyBarKey) = prefs.setKeyBarKeys(listOf(key) + keys.filter { it.id != key.id })

    fun removeKey(index: Int) = prefs.setKeyBarKeys(keys.filterIndexed { i, _ -> i != index })

    fun moveKey(from: Int, to: Int) = prefs.setKeyBarKeys(keys.moved(from, to))

    fun addReply(text: String) {
        val reply = text.trim()
        if (reply.isNotEmpty() && reply !in replies) prefs.setChatReplies(replies + reply)
    }

    fun removeReply(index: Int) = prefs.setChatReplies(replies.filterIndexed { i, _ -> i != index })

    fun moveReply(from: Int, to: Int) = prefs.setChatReplies(replies.moved(from, to))

    fun reset() {
        prefs.setKeyBarKeys(KeyBarSetupDefaults.keys)
        prefs.setChatReplies(KeyBarSetupDefaults.replies)
    }
}

private val KeyBarSetupDefaults = KeyBarSetup()

/** [from] moved to [to], both clamped to the list. */
internal fun <T> List<T>.moved(from: Int, to: Int): List<T> {
    if (from !in indices) return this
    val next = toMutableList()
    val item = next.removeAt(from)
    next.add(to.coerceIn(0, next.size), item)
    return next
}
