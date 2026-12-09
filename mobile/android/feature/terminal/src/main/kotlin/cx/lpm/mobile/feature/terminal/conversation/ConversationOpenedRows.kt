package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf

/**
 * The finished turns' work rows opened, and the replies whose changed files show, by
 * key: iOS `AgentConversationView.opened`. They all shut when a new prompt goes in, or
 * on Collapse All.
 */
@Stable
internal class ConversationOpenedRows(initial: Set<String> = emptySet()) {
    var keys by mutableStateOf(initial)
        private set

    fun isOpen(key: String): Boolean = key in keys

    fun toggle(key: String) {
        keys = if (key in keys) keys - key else keys + key
    }

    fun clear() {
        if (keys.isNotEmpty()) keys = emptySet()
    }

    companion object {
        val Saver = Saver<ConversationOpenedRows, ArrayList<String>>(
            save = { ArrayList(it.keys) },
            restore = { ConversationOpenedRows(it.toSet()) }
        )
    }
}

/** The conversation's opened rows; null outside one, where each row keeps its own. */
internal val LocalOpenedRows = staticCompositionLocalOf<ConversationOpenedRows?> { null }

/**
 * Gives [content] a conversation's opened rows. When the newest prompt, [newestPrompt],
 * is a new one, they all shut, so what was opened to read the turns before doesn't push
 * the new turn down; null, as in an agent's own chat, never shuts them.
 */
@Composable
internal fun ProvideOpenedRows(newestPrompt: String?, content: @Composable () -> Unit) {
    val opened = rememberSaveable(saver = ConversationOpenedRows.Saver) { ConversationOpenedRows() }
    val was = remember { mutableStateOf(newestPrompt) }
    LaunchedEffect(newestPrompt) {
        if (was.value != null && newestPrompt != null && was.value != newestPrompt) opened.clear()
        was.value = newestPrompt
    }
    CompositionLocalProvider(LocalOpenedRows provides opened, content = content)
}

/**
 * Whether the row kept under [key] is open, and the way to open or shut it. Only the
 * rows whose own fold changes are drawn again.
 */
@Composable
internal fun rememberOpenedRow(key: String): Pair<Boolean, () -> Unit> {
    val rows = LocalOpenedRows.current
    var own by rememberSaveable(key) { mutableStateOf(false) }
    val shared by remember(rows, key) { derivedStateOf { rows?.isOpen(key) } }
    return (shared ?: own) to { if (rows != null) rows.toggle(key) else own = !own }
}
