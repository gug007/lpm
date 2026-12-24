package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp

private val GAP = 12.dp
private val ROWS = 8.dp
private val TOGGLES = 14.dp

/**
 * A question and its answers on one line where both fit, else the question whole on lines
 * of its own and the answers under it. The [toggles] end the line the answers are on.
 */
@Composable
internal fun ConversationAskLine(
    asks: @Composable () -> Unit,
    answers: @Composable () -> Unit,
    toggles: @Composable () -> Unit,
    modifier: Modifier = Modifier
) {
    Layout(
        content = {
            Box { asks() }
            Box { answers() }
            Row(
                horizontalArrangement = Arrangement.spacedBy(TOGGLES),
                verticalAlignment = Alignment.CenterVertically
            ) { toggles() }
        },
        modifier = modifier
    ) { (asking, answering, toggling), constraints ->
        val width = constraints.maxWidth
        val gap = GAP.roundToPx()
        val end = toggling.measure(Constraints(maxWidth = width))
        val room = (width - end.width - gap).coerceAtLeast(0)
        val one = answering.maxIntrinsicWidth(Constraints.Infinity)
        val fits = asking.maxIntrinsicWidth(Constraints.Infinity) + gap + one <= room
        val asked = asking.measure(Constraints(maxWidth = if (fits) room - gap - one else width))
        val answer = answering.measure(Constraints(maxWidth = if (fits) one else room))
        val line = maxOf(answer.height, end.height, if (fits) asked.height else 0)
        val top = if (fits) 0 else asked.height + ROWS.roundToPx()
        layout(width, top + line) {
            asked.placeRelative(0, if (fits) (line - asked.height) / 2 else 0)
            answer.placeRelative(
                if (fits) room - answer.width else 0,
                top + (line - answer.height) / 2
            )
            end.placeRelative(width - end.width, top + (line - end.height) / 2)
        }
    }
}
