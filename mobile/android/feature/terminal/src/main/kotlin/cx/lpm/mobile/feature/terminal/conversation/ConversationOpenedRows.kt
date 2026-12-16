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
 * on Collapse All. The detailed view draws turns' work open, less what the reader [shut].
 */
@Stable
internal class ConversationOpenedRows(
    opened: Set<String> = emptySet(),
    shut: Set<String> = emptySet(),
    /** Marks what the reader opened or shut in this view of the chat, from what they did in one before. */
    val view: Long = System.nanoTime()
) {
    var keys by mutableStateOf(opened)
        private set
    var shut by mutableStateOf(shut)
        private set

    fun isOpen(key: String): Boolean = key in keys

    fun open(key: String) {
        if (key !in keys) keys = keys + key
        if (key in shut) shut = shut - key
    }

    fun toggleShut(key: String) {
        shut = if (key in shut) shut - key else shut + key
    }

    fun toggle(key: String) {
        keys = if (key in keys) keys - key else keys + key
    }

    fun clear() {
        if (keys.isNotEmpty()) keys = emptySet()
    }

    companion object {
        val Saver =
            Saver<ConversationOpenedRows, Triple<ArrayList<String>, ArrayList<String>, Long>>(
                save = { Triple(ArrayList(it.keys), ArrayList(it.shut), it.view) },
                restore = { (opened, shut, view) ->
                    ConversationOpenedRows(opened.toSet(), shut.toSet(), view)
                }
            )
    }
}

/** The conversation's opened rows; null outside one, where each row keeps its own. */
internal val LocalOpenedRows = staticCompositionLocalOf<ConversationOpenedRows?> { null }

/**
 * Gives [content] a conversation's opened rows. When the newest prompt, [newestPrompt],
 * is a new one, they all shut, so what was opened to read the turns before doesn't push
 * the new turn down; null, as in an agent's own chat, never shuts them. Another view of the
 * chat picked draws every fold its own way. A reader who stayed up there as they sent it is
 * still [reading] them.
 */
@Composable
internal fun ProvideOpenedRows(
    newestPrompt: String?,
    reading: Boolean = false,
    content: @Composable () -> Unit
) {
    val mode = LocalConversationView.current
    val opened = rememberSaveable(mode, saver = ConversationOpenedRows.Saver) {
        ConversationOpenedRows()
    }
    val was = remember { mutableStateOf(newestPrompt) }
    LaunchedEffect(newestPrompt, opened) {
        val new = was.value != null && newestPrompt != null && was.value != newestPrompt
        if (new && !reading) opened.clear()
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

/** Whether a turn's work line is open, and the way to open or shut it. */
@Composable
internal fun rememberOpenedWork(key: String): Pair<Boolean, () -> Unit> {
    val rows = LocalOpenedRows.current
    val opened = rememberOpenedRow(key)
    if (rows == null || !detailedChat()) return opened
    val shut by remember(rows, key) { derivedStateOf { key in rows.shut } }
    return !shut to { rows.toggleShut(key) }
}

/**
 * Whether the reader opened or shut a fold of [key]'s that the view of the chat draws its own
 * way, and the way to do it; null leaves it as that view has it, as picking another does.
 */
@Composable
internal fun rememberPicked(key: Any? = null): Pair<Boolean?, (Boolean) -> Unit> {
    val view = LocalOpenedRows.current?.view ?: 0
    var picked by rememberSaveable(key) { mutableStateOf<Pair<Long, Boolean>?>(null) }
    return picked?.takeIf { it.first == view }?.second to { picked = view to it }
}
