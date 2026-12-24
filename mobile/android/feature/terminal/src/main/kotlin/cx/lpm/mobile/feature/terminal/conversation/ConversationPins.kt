package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import cx.lpm.mobile.core.model.PlacedPin
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** What a chat's pins ask the Mac for. */
internal class ConversationPinActions(
    val onPin: (id: String, at: Long?, text: String) -> Unit = { _, _, _ -> },
    val onUnpin: (id: String) -> Unit = {},
    /** Loads the conversation back to an entry; false when it couldn't. */
    val loadBack: suspend (id: String) -> Boolean = { false }
)

/** What the chat's messages pin with, kept to what [state] says is pinned. */
@Composable
internal fun rememberConversationPinning(
    state: ConversationUiState,
    actions: ConversationPinActions
): ConversationPinning {
    val pinning = remember { ConversationPinning() }
    val pinned = remember(state.pins) { state.pins?.mapTo(HashSet()) { it.id } }
    SideEffect {
        pinning.pinned = pinned
        pinning.toggle = { id, at, text ->
            if (pinned?.contains(id) == true) actions.onUnpin(id) else actions.onPin(id, at, text)
        }
    }
    return pinning
}

/**
 * The prompt line with the pins' count on it, which is there from the chat's start while
 * there are any, [onShow] going to a prompt's row, and the way back to each pin. One not
 * loaded yet is loaded back to first, and one folded into a turn's work has the work
 * opened (iOS `ConversationPinsLayer`). [indexOf] is a row's place in [list].
 */
@Composable
internal fun ConversationPins(
    state: ConversationUiState,
    list: LazyListState,
    follow: ConversationFollow,
    pinning: ConversationPinning,
    actions: ConversationPinActions,
    seesEnd: Boolean,
    onShow: (String) -> Unit,
    indexOf: (ConversationUiState, row: String) -> Int?,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val opened = LocalOpenedRows.current
    val latest by rememberUpdatedState(state)
    val detailed by rememberUpdatedState(detailedChat())

    // Where [pin] is once the work it's in is open, which can put that work in the list, or
    // its message on a row of its own there.
    suspend fun unfolded(pin: PlacedPin): PlacedPin? {
        val row = pin.row ?: return null
        opened?.open(row)
        fun found() = latest.placed.firstOrNull { it.id == pin.id }
            ?.takeIf { at ->
                !(detailed && at.folded) && at.row?.let { indexOf(latest, it) } != null
            }
        return found() ?: withTimeoutOrNull(DRAWN_MS) {
            snapshotFlow { found() }.filterNotNull().first().also { drawnNext() }
        }
    }

    suspend fun arrive(pin: PlacedPin) {
        val there = (if (pin.folded) unfolded(pin) else pin) ?: return
        val at = there.row?.let { indexOf(latest, it) } ?: return
        pinning.arrived = ConversationPinning.Arrival(pin.id)
        val within: suspend () -> Float? = { pinning.drawnTop(pin.id) }
        follow.open(at, within.takeIf { there.folded })
    }

    suspend fun find(id: String) {
        pinning.finding = id
        val there = try {
            actions.loadBack(id)
        } finally {
            pinning.finding = null
        }
        if (!there) return
        val found = withTimeoutOrNull(DRAWN_MS) {
            snapshotFlow { latest.placed.firstOrNull { it.id == id && it.row != null } }
                .filterNotNull().first()
        } ?: return
        drawnNext()
        arrive(found)
    }

    ArrivalEnds(pinning)
    if (state.placed.isNotEmpty()) {
        ConversationPinnedPromptOver(list, state.rows, ROW_GAP, seesEnd, onShow, modifier) {
            ConversationPinsChip(
                placed = state.placed,
                finding = pinning.finding != null,
                onGo = { pin ->
                    if (pinning.finding == null) {
                        scope.launch { if (pin.row == null) find(pin.id) else arrive(pin) }
                    }
                },
                onUnpin = actions.onUnpin
            )
        }
    }
}

/** A message a pin led to stays tinted for a moment, so it isn't again as it scrolls back in. */
@Composable
private fun ArrivalEnds(pinning: ConversationPinning) {
    val arrived = pinning.arrived ?: return
    LaunchedEffect(arrived) {
        delay(ARRIVED_MS)
        pinning.arrived = null
    }
}

/** The list takes new rows on the next frame. */
internal suspend fun drawnNext() = repeat(2) { withFrameNanos {} }

/** Where a message just opened is drawn, within a few frames. */
private suspend fun ConversationPinning.drawnTop(id: String): Float? {
    repeat(FRAMES) {
        withFrameNanos {}
        topOf(id)?.let { return it }
    }
    return null
}

private const val ARRIVED_MS = 1_900L
internal const val DRAWN_MS = 5_000L
private const val FRAMES = 12
