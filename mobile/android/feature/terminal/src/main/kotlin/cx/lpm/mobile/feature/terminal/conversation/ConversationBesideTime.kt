package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.dp

private val GAP = 8.dp
private val MARGIN = 40.dp

/** The pin in the margin, which the time stays clear of. */
private val PIN = 16.dp

/** Level with the last line in the bubble. */
private val LIFT = 12.dp

/**
 * A prompt's [bubble] at the right edge with its [time] to the left, level with its last
 * line and read out after it. The bubble gets the rest of the width, or without a time all
 * but a margin.
 */
@Composable
internal fun ConversationBesideTime(
    time: @Composable () -> Unit,
    pinned: Boolean,
    modifier: Modifier = Modifier,
    bubble: @Composable BoxScope.() -> Unit
) {
    Layout(
        content = {
            Box(content = bubble)
            Box { time() }
        },
        modifier = modifier
    ) { (saying, timing), constraints ->
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val clock = timing.measure(loose)
        val aside = GAP.roundToPx() + if (pinned) PIN.roundToPx() else 0
        val taken = if (clock.width > 0) clock.width + aside else MARGIN.roundToPx()
        val said = saying.measure(
            loose.copy(maxWidth = (constraints.maxWidth - taken).coerceAtLeast(0))
        )
        layout(constraints.maxWidth, said.height) {
            val start = constraints.maxWidth - said.width
            said.placeRelative(start, 0)
            clock.placeRelative(
                start - aside - clock.width,
                said.height - clock.height - LIFT.roundToPx()
            )
        }
    }
}
