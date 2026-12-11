package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp

private val GAP = 12.dp
private val ROWS = 8.dp

/**
 * A question and its answers on one line where both fit, else the answers on a line of
 * their own. The [toggle] ends the first line.
 */
@Composable
internal fun ConversationAskLine(
    asks: @Composable () -> Unit,
    answers: @Composable () -> Unit,
    toggle: (@Composable () -> Unit)?,
    modifier: Modifier = Modifier
) {
    Layout(
        content = {
            Box { asks() }
            Box { answers() }
            Box { toggle?.invoke() }
        },
        modifier = modifier
    ) { (asking, answering, toggling), constraints ->
        val width = constraints.maxWidth
        val gap = GAP.roundToPx()
        val loose = Constraints(maxWidth = width)
        val end = toggling.measure(loose)
        val room = width - if (end.width > 0) end.width + gap else 0
        val one = answering.maxIntrinsicWidth(Constraints.Infinity)
        val fits = asking.maxIntrinsicWidth(Constraints.Infinity) + gap + one <= room
        val asked = asking.measure(Constraints(maxWidth = if (fits) room - gap - one else room))
        val answer = answering.measure(Constraints(maxWidth = if (fits) one else width))
        val first = maxOf(asked.height, end.height, if (fits) answer.height else 0)
        val height = if (fits) first else first + ROWS.roundToPx() + answer.height
        layout(width, height) {
            asked.placeRelative(0, (first - asked.height) / 2)
            end.placeRelative(width - end.width, (first - end.height) / 2)
            if (fits) {
                answer.placeRelative(room - answer.width, (first - answer.height) / 2)
            } else {
                answer.placeRelative(0, height - answer.height)
            }
        }
    }
}
