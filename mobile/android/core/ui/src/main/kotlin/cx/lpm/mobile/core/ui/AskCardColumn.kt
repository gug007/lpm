package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.layoutId
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import kotlinx.coroutines.launch

/** The most height a question pinned over the composer may take, in pixels, known as it's laid out. */
@Stable
class AskRoom {
    internal var height by mutableIntStateOf(Constraints.Infinity)
}

/** The room of the question this is in; null where it scrolls with what's around it. */
val LocalAskRoom = compositionLocalOf<AskRoom?> { null }

private val LIST_ROOM = 460.dp

/**
 * Gives a question in a list of agents so much room and no more, so a long command leaves
 * its answers a glance away.
 */
@Composable
fun AskListRoom(content: @Composable () -> Unit) {
    val height = with(LocalDensity.current) { LIST_ROOM.roundToPx() }
    val room = remember { AskRoom() }.also { it.height = height }
    CompositionLocalProvider(LocalAskRoom provides room, content = content)
}

/** No taller than [share] of the height there is, which it tells [room]. */
fun Modifier.askRoom(room: AskRoom, share: Float): Modifier = layout { measurable, constraints ->
    val most = if (constraints.hasBoundedHeight) {
        (constraints.maxHeight * share).toInt()
    } else {
        Constraints.Infinity
    }
    room.height = most
    val placeable = measurable.measure(constraints.copy(minHeight = 0, maxHeight = most))
    layout(placeable.width, placeable.height) { placeable.place(0, 0) }
}

private const val SUBJECT = "subject"
private val LEAST = 96.dp

/**
 * A question's card, its parts one under the other. Over the room it has
 * ([LocalAskRoom], less [inset] around it), what the question is about ([AskCardSubject])
 * gives up height to fit it, down to a few lines, so the answers under it stay in view:
 * iOS `AskCardLayout`.
 */
@Composable
internal fun AskCardColumn(
    spacing: Dp,
    inset: Dp,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    val room = LocalAskRoom.current
    Layout(content, modifier) { measurables, constraints ->
        val loose = constraints.copy(minWidth = 0, minHeight = 0, maxHeight = Constraints.Infinity)
        val gap = spacing.roundToPx()
        val subject = measurables.indexOfFirst { it.layoutId == SUBJECT }
        val parts = measurables.mapIndexed { at, part ->
            if (at == subject && room != null) null else part.measure(loose)
        }
        val gaps = gap * (measurables.size - 1).coerceAtLeast(0)
        val others = parts.sumOf { it?.height ?: 0 } + gaps
        val placeables = parts.mapIndexed { at, part ->
            part ?: measurables[at].measure(
                loose.copy(
                    maxHeight = if (room == null || room.height == Constraints.Infinity) {
                        Constraints.Infinity
                    } else {
                        (room.height - inset.roundToPx() * 2 - others)
                            .coerceAtLeast(LEAST.roundToPx())
                    }
                )
            )
        }
        val width = if (constraints.hasBoundedWidth) {
            constraints.maxWidth
        } else {
            placeables.maxOfOrNull { it.width } ?: 0
        }
        layout(width, placeables.sumOf { it.height } + gaps) {
            var y = 0
            placeables.forEach {
                it.placeRelative(0, y)
                y += it.height + gap
            }
        }
    }
}

/**
 * What a question is about, scrolling on its own where the card has only so much room,
 * with how much of it is still below. [folded] lines its parts fold away are below too.
 */
@Composable
internal fun AskCardSubject(spacing: Dp, folded: Int = 0, content: @Composable () -> Unit) {
    val scrolls = LocalAskRoom.current != null
    val scroll = rememberScrollState()
    val scope = rememberCoroutineScope()
    val line = LpmTheme.typography.footnote.lineHeight
    val density = LocalDensity.current
    val left by remember(density, line) {
        derivedStateOf {
            with(density) {
                askLinesLeft(scroll.maxValue - scroll.value, AskMoreLinesBar.toPx(), line.toPx())
            }
        }
    }
    Box(Modifier.layoutId(SUBJECT)) {
        Column(
            if (scrolls) Modifier.verticalScroll(scroll) else Modifier,
            verticalArrangement = Arrangement.spacedBy(spacing)
        ) { content() }
        if (scrolls && left > 0) {
            AskMoreLines(
                count = left + folded,
                onEnd = { scope.launch { scroll.animateScrollTo(scroll.maxValue) } },
                modifier = Modifier.align(Alignment.BottomCenter)
            )
        }
    }
}
