package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import cx.lpm.mobile.core.model.AgentStatusReply
import cx.lpm.mobile.core.model.ChatCommand
import cx.lpm.mobile.core.model.ConversationItem

/**
 * What /rewind and /status sent from the composer open over a tab's chat, rather than
 * in the terminal under it (iOS `ConversationCommandSheets`). [asked] is taken with
 * [onTake] as it comes; a prompt picked to go back to is asked about as "Rewind to Here"
 * asks.
 */
@Composable
internal fun ConversationCommandSheets(
    asked: ChatCommand?,
    onTake: () -> ChatCommand?,
    items: List<ConversationItem>,
    more: Boolean,
    loadingEarlier: Boolean,
    onEarlier: () -> Unit,
    readStatus: suspend () -> AgentStatusReply,
    onPick: (ConversationItem) -> Unit
) {
    var open by remember { mutableStateOf<ChatCommand?>(null) }
    val take by rememberUpdatedState(onTake)
    LaunchedEffect(asked) {
        if (asked != null) take()?.let { open = it }
    }
    when (open) {
        ChatCommand.Rewind -> ConversationRewindPicker(
            items = items,
            more = more,
            loadingEarlier = loadingEarlier,
            onEarlier = onEarlier,
            onPick = { item ->
                open = null
                onPick(item)
            },
            onDismiss = { open = null }
        )

        ChatCommand.Status -> ConversationStatusSheet(
            read = readStatus,
            onDismiss = { open = null }
        )

        null -> Unit
    }
}
