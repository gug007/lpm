package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import cx.lpm.mobile.core.data.conversation.PendingPrompt
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.filter

private const val TOLD_MS = 1_500L

/** What became of a prompt sent without scrolling, whose bubble is out of sight. */
internal enum class SentNote { Sent, Failed }

/**
 * A reader who sent a prompt without scrolling, left where they are until they're back at
 * the end (iOS `ConversationStay`).
 */
@Stable
internal class ConversationStay {
    var on by mutableStateOf(false)
        private set

    /**
     * The turns going on as the prompts went out: they'd fold their work away from under
     * the reader as the prompts land.
     */
    var turns by mutableStateOf(emptySet<String>())
        private set

    /** The prompt just sent, for the moment that says it went. */
    var sent by mutableStateOf<String?>(null)
        private set

    /** Prompts went from [was] to [now], with the turn [live] going on. */
    fun read(was: List<PendingPrompt>, now: List<PendingPrompt>, live: String?) {
        val last = now.lastOrNull()?.takeIf { it.stay } ?: return
        if (was.any { it.id == last.id }) return
        on = true
        sent = last.id
        if (live != null) turns = turns + live
    }

    fun told() {
        sent = null
    }

    fun end() {
        on = false
        turns = emptySet()
        sent = null
    }

    fun note(sending: List<PendingPrompt>): SentNote? = when {
        sending.any { it.stay && it.failed } -> SentNote.Failed
        sent != null -> SentNote.Sent
        else -> null
    }
}

/** Keeps [stay] with what's sent from [state]'s chat; [onHoldTurns] hears the turns to leave open. */
@Composable
internal fun FollowStay(
    stay: ConversationStay,
    state: ConversationUiState,
    follow: ConversationFollow,
    onHoldTurns: (Set<String>) -> Unit
) {
    val latest by rememberUpdatedState(state)
    val hold by rememberUpdatedState(onHoldTurns)
    LaunchedEffect(stay, follow) {
        var was = latest.sending
        snapshotFlow { latest.sending }.collect { now ->
            if (!follow.atEnd) stay.read(was, now, latest.liveTurn)
            was = now
            if (stay.turns.isNotEmpty()) hold(stay.turns)
        }
    }
    LaunchedEffect(stay, follow) {
        snapshotFlow { follow.seesEnd }.filter { it }.collect {
            stay.end()
            hold(emptySet())
        }
    }
    LaunchedEffect(stay.sent) {
        if (stay.sent == null) return@LaunchedEffect
        delay(TOLD_MS)
        stay.told()
    }
}
