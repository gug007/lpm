package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.holder
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull

/** How far above the end still counts as reading it: a couple of lines. */
private val FOLLOW_SLACK = 40.dp

/**
 * Where the reader is in a list laid out from the end up (iOS `FollowingScrollView`):
 * whether they're at the end, so new entries keep it in view, and the newest entry
 * when they left it. Only scrolling decides it; new entries just grow the list.
 * [endGap] is the room the first item, the end marker, takes with the gap after it.
 */
@Stable
internal class ConversationFollow(
    val list: LazyListState,
    private val endGap: Int,
    private val slack: Int
) {
    enum class Heading { End, Start }

    var atEnd by mutableStateOf(true)

    /** The room left over an item brought to the top, for a bar drawn across it. */
    var above = 0

    /** On the way to the end or to where the screen opens: passing by isn't the reader moving. */
    var heading by mutableStateOf<Heading?>(null)
        private set

    /** The newest entry when the reader left the end. */
    var leftAt by mutableStateOf<String?>(null)

    /** The reader is within [FOLLOW_SLACK] of the end, laid out as it is now. */
    val nearEnd: Boolean get() = isWithin(slack)

    /** The end is on screen, with nothing left to scroll to. */
    private val showsEnd: Boolean get() = isWithin(0)

    private fun isWithin(slack: Int): Boolean {
        val first = list.layoutInfo.visibleItemsInfo.firstOrNull() ?: return false
        val distance = when (first.index) {
            0 -> -first.offset
            1 -> -first.offset + endGap
            else -> return false
        }
        return distance <= slack
    }

    /** The end is on screen, and not on the way somewhere. */
    val seesEnd: Boolean get() = heading == null && nearEnd

    /** The reader scrolled: where they stopped decides whether they're at the end. */
    fun scrolled() {
        val near = nearEnd
        when (heading) {
            Heading.End -> if (near) heading = null
            Heading.Start -> Unit
            null -> atEnd = near
        }
    }

    /** Item [index] is on screen from its top on. */
    fun shows(index: Int): Boolean {
        val info = list.layoutInfo
        val item = info.visibleItemsInfo.firstOrNull { it.index == index } ?: return false
        return item.offset + item.size <= info.viewportEndOffset - above
    }

    /** Another view of the chat was laid out around the reader, which can be its end now. */
    suspend fun held() {
        withFrameNanos {}
        if (heading == null) atEnd = nearEnd
    }

    /** Keeps what the reader looks at in place in [list], where [indexOf] finds its rows. */
    fun heldRow(indexOf: (key: Any) -> Int?) = ConversationHeldRow(
        list,
        atEnd = { atEnd },
        indexOf = indexOf,
        above = { above },
        moving = { heading != null },
        onHold = { atEnd = showsEnd }
    )

    /**
     * Follows the reader: only scrolling takes them from the end, and rows that get shorter
     * can bring it back. With a line [held] in place, they're only there once it's all in view.
     */
    suspend fun watch(held: ConversationHeldRow) {
        var was = false
        var wasNear = true
        snapshotFlow { Triple(list.isScrollInProgress, nearEnd, showsEnd) }
            .collect { (scrolling, near, end) ->
                if ((scrolling || was) && !held.holdsLine) {
                    scrolled()
                } else if (heading == null && (end || (near && !wasNear))) {
                    atEnd = true
                }
                was = scrolling
                wasNear = near
            }
    }

    suspend fun toEnd() {
        heading = Heading.End
        atEnd = true
        try {
            list.animateScrollToItem(0)
            // Rows learn their heights on the way, so the end may have moved.
            list.scrollToItem(0)
        } finally {
            if (heading == Heading.End) heading = null
        }
    }

    /**
     * Opens on item [index], its top [above] below the top; less than a screen from the
     * end shows the end. [within] finds the part of it to bring there instead, as how far
     * it's drawn under the list's top.
     */
    suspend fun open(index: Int, within: (suspend () -> Float?)? = null) {
        heading = Heading.Start
        try {
            list.scrollToItem(index)
            val info = list.layoutInfo
            info.visibleItemsInfo.firstOrNull { it.index == index }?.let { item ->
                list.scrollBy((item.offset + item.size - info.viewportEndOffset + above).toFloat())
            }
            within?.invoke()?.let { top -> list.scrollBy(above - top) }
        } finally {
            heading = null
            atEnd = nearEnd
        }
    }
}

@Composable
internal fun rememberConversationFollow(
    list: LazyListState,
    endGap: Dp,
    above: Dp = 0.dp
): ConversationFollow {
    val density = LocalDensity.current
    // Pins coming or going change the room above, which leaves the reader where they are.
    return remember(list, density, endGap) {
        with(density) {
            ConversationFollow(list, endGap.roundToPx(), FOLLOW_SLACK.roundToPx())
        }
    }.also { it.above = with(density) { above.roundToPx() } }
}

/** An entry to bring to the top of a conversation; asking for the same one again is another ask. */
internal class ConversationReveal(val id: String)

/**
 * Brings each new [reveal]'s entry to the top, opening the work it's folded into, or in where
 * the chat's view leaves it out.
 */
@Composable
internal fun ConversationReveals(
    reveal: ConversationReveal?,
    viewed: ConversationViewed,
    follow: ConversationFollow,
    indexOf: (ConversationUiState, row: String) -> Int?
) {
    val latest by rememberUpdatedState(viewed)
    val folds by rememberUpdatedState(LocalOpenedRows.current)
    val place by rememberUpdatedState(indexOf)
    LaunchedEffect(reveal) {
        val entry = reveal?.id ?: return@LaunchedEffect
        fun at() = latest.rowOf(entry)?.let { place(latest.state, it) }
        val holder = latest.drawn.holder(entry)?.row
            ?: latest.all.firstOrNull { it.holds(entry) }
            ?: return@LaunchedEffect
        if (holder is ConversationRow.Work) {
            folds?.open(holder.id)
            drawnNext()
        }
        val index = at() ?: withTimeoutOrNull(DRAWN_MS) {
            snapshotFlow { at() }.filterNotNull().first().also { drawnNext() }
        }
        if (index != null) follow.open(index)
    }
}
