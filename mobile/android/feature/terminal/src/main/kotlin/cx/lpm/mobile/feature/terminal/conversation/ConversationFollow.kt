package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** How far above the end still counts as reading it: a couple of lines. */
private val FOLLOW_SLACK = 40.dp

/**
 * Where the reader is in a list laid out from the end up (iOS `FollowingScrollView`):
 * whether they're at the end, so new entries keep it in view, and the newest entry
 * when they left it. Only scrolling decides it; new entries just grow the list.
 * [endGap] is the room the first item, the end marker, takes with the gap after it;
 * [above] the room left over an item brought to the top, for a bar drawn across it.
 */
@Stable
internal class ConversationFollow(
    val list: LazyListState,
    private val endGap: Int,
    private val slack: Int,
    private val above: Int = 0
) {
    enum class Heading { End, Start }

    var atEnd by mutableStateOf(true)

    /** On the way to the end or to where the screen opens: passing by isn't the reader moving. */
    var heading by mutableStateOf<Heading?>(null)
        private set

    /** The newest entry when the reader left the end. */
    var leftAt by mutableStateOf<String?>(null)

    /** The reader is within [FOLLOW_SLACK] of the end, laid out as it is now. */
    val nearEnd: Boolean
        get() {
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
     * end shows the end.
     */
    suspend fun open(index: Int) {
        heading = Heading.Start
        try {
            list.scrollToItem(index)
            val info = list.layoutInfo
            info.visibleItemsInfo.firstOrNull { it.index == index }?.let { item ->
                list.scrollBy((item.offset + item.size - info.viewportEndOffset + above).toFloat())
            }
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
    return remember(list, density, endGap, above) {
        with(density) {
            ConversationFollow(
                list,
                endGap.roundToPx(),
                FOLLOW_SLACK.roundToPx(),
                above.roundToPx()
            )
        }
    }
}

/** A row to bring to the top of a conversation; asking for the same one again is another ask. */
internal class ConversationReveal(val id: String)
