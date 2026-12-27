package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import cx.lpm.mobile.core.model.ConversationItem
import kotlinx.coroutines.launch

/**
 * The reply to bring to its first line as the turn it ends is over (iOS
 * `ConversationReplyLanding`, the desktop's useConversationScroll.ts).
 */
internal class ConversationReplyLanding {
    /** What the last turn that's over ended on; null until the chat is loaded. */
    private var ended: String? = null

    /**
     * The chat's newest entry is [last]; its id when it's the answer that ended a turn, once.
     * The entries the chat opens on aren't landing.
     */
    fun read(last: ConversationItem?, live: Boolean, loaded: Boolean): String? {
        if (!loaded) return null
        val id = last?.id.orEmpty()
        val before = ended
        if (before == null) {
            ended = id
            return null
        }
        if (live || before == id) return null
        ended = id
        return id.takeIf { last?.kind is ConversationItem.Kind.Text }
    }
}

/**
 * A reader who followed a turn to its end gets a reply taller than the chat from its first
 * line, not its last. [indexOf] is a row's place in the list.
 */
@Composable
internal fun ConversationReplyLands(
    viewed: ConversationViewed,
    follow: ConversationFollow,
    indexOf: (ConversationUiState, row: String) -> Int?
) {
    val latest by rememberUpdatedState(viewed)
    val place by rememberUpdatedState(indexOf)
    LaunchedEffect(follow) {
        val landing = ConversationReplyLanding()
        snapshotFlow { latest.state }.collect { state ->
            val reply = landing.read(state.items.lastOrNull(), state.paced, state.loaded)
                ?: return@collect
            if (!follow.atEnd) return@collect
            launch {
                drawnNext()
                val at = latest.rowOf(reply)?.let { place(latest.state, it) }
                if (at != null && follow.atEnd && !follow.shows(at)) follow.open(at)
            }
        }
    }
}
