package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.OnUserDrag
import cx.lpm.mobile.core.designsystem.component.ReadingFollow

/**
 * The list's part in following a reply read aloud: the reader dragging it leaves what's
 * read where it is, and asked to bring it back while its row (at [index]) is off screen,
 * where it isn't laid out to bring itself into view, the list goes to the row first.
 */
@Composable
internal fun FollowReading(list: LazyListState, follow: ReadingFollow?, index: () -> Int?) {
    OnUserDrag(list.interactionSource) { follow?.leave?.invoke() }
    val indexOf by rememberUpdatedState(index)
    val request = follow?.request
    if (request != null) {
        LaunchedEffect(request) {
            val row = indexOf() ?: return@LaunchedEffect
            if (list.layoutInfo.visibleItemsInfo.none { it.index == row }) {
                list.animateScrollToItem(row)
            }
        }
    }
}

/**
 * How far the list's own buttons at its foot rise to clear "Back to reading" while it
 * shows, read where they're placed so the rise doesn't compose the list again.
 */
@Composable
internal fun readingLift(follow: ReadingFollow?): State<Dp> = animateDpAsState(
    if (follow?.away == true) BACK_TO_READING else 0.dp,
    tween(150),
    label = "readingLift"
)

/** "Back to reading" over the mini player: its capsule's top, above the list's foot. */
private val BACK_TO_READING = 42.dp
