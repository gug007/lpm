package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationShortPlan
import cx.lpm.mobile.core.model.ConversationTodo
import cx.lpm.mobile.feature.terminal.R

/**
 * A long plan while the agent works through it: what's done on one line, what it's on, the
 * two after and how many are left (the desktop's ConversationPlanShort). Opened, it stays
 * whole for the [turn], whichever items are ticked off meanwhile.
 */
@Composable
internal fun ConversationPlanShort(
    todos: List<ConversationTodo>,
    plan: ConversationShortPlan,
    turn: String?
) {
    var whole by rememberSaveable(turn) { mutableStateOf(false) }
    val toggle = rememberReaderToggle(foot = true)
    if (!whole && plan.done > 0) Done(plan.done)
    (if (whole) todos else plan.next).forEach { ConversationTodoLine(it) }
    LinkButton(
        text = when {
            whole -> stringResource(R.string.conversation_show_less)

            plan.left == 0 -> stringResource(R.string.conversation_plan_all, todos.size)

            else -> stringResource(
                if (plan.after) {
                    R.string.conversation_plan_after
                } else {
                    R.string.conversation_plan_more
                },
                plan.left,
                todos.size
            )
        },
        onClick = { toggle.flip(whole) { whole = it } },
        modifier = toggle.place.padding(start = 22.dp),
        textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
    )
}

@Composable
private fun Done(count: Int) {
    val colors = LpmTheme.colors
    Row(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.width(14.dp), contentAlignment = Alignment.Center) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_check),
                contentDescription = null,
                tint = colors.green,
                modifier = Modifier.requiredSize(16.dp)
            )
        }
        Text(
            text = stringResource(R.string.conversation_plan_done_short, count),
            style = LpmTheme.typography.subheadline.copy(fontFeatureSettings = "tnum"),
            color = colors.tertiaryLabel
        )
    }
}
