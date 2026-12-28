package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationShortPlan
import cx.lpm.mobile.core.model.ConversationTodo
import cx.lpm.mobile.feature.terminal.R

private val BAR_WIDTH = 60.dp

/**
 * An agent's to-do list: what's done, what it's on, and what's left. Once every item is
 * done the list has nothing left to tell, so it folds to its line. The one of the [turn] in
 * progress stays short while it's long.
 */
@Composable
internal fun ConversationPlanCard(
    todos: List<ConversationTodo>,
    modifier: Modifier = Modifier,
    turn: String? = null
) {
    val done = todos.count { it.state == ConversationTodo.State.Done }
    val finished = todos.isNotEmpty() && done == todos.size
    var expanded by rememberSaveable { mutableStateOf(false) }
    Column(
        modifier
            .fillMaxWidth()
            .background(LpmTheme.colors.label.copy(alpha = 0.05f), RoundedCornerShape(12.dp))
            .padding(vertical = 10.dp, horizontal = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Header(
            done = done,
            total = todos.size,
            expanded = expanded.takeIf { finished },
            onToggle = { expanded = !expanded }
        )
        val short = remember(todos, turn) { turn?.let { ConversationShortPlan.of(todos) } }
        when {
            short != null -> ConversationPlanShort(todos, short, turn)
            !finished || expanded -> todos.forEach { ConversationTodoLine(it) }
        }
    }
}

/** The list's line: a heading, or the button that opens a finished list ([expanded] set). */
@Composable
private fun Header(done: Int, total: Int, expanded: Boolean?, onToggle: () -> Unit) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.subheadline
    val spoken = stringResource(R.string.conversation_plan_spoken, done, total)
    val state = stringResource(
        if (expanded == true) R.string.conversation_expanded else R.string.conversation_collapsed
    )
    val toggle = rememberReaderToggle()
    val semantics = if (expanded == null) {
        Modifier.clearAndSetSemantics {
            contentDescription = spoken
            heading()
        }
    } else {
        toggle.place
            .clickable(interactionSource = null, indication = null, role = Role.Button) {
                toggle(opens = !expanded)
                onToggle()
            }
            .clearAndSetSemantics {
                contentDescription = spoken
                stateDescription = state
            }
    }
    Row(
        Modifier
            .fillMaxWidth()
            .then(semantics),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_checklist),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(18.dp)
        )
        Text(
            text = stringResource(R.string.conversation_plan),
            style = style.copy(fontWeight = FontWeight.SemiBold),
            color = colors.label
        )
        Text(
            text = stringResource(R.string.conversation_plan_done, done, total),
            style = style.copy(fontFeatureSettings = "tnum"),
            color = colors.tertiaryLabel,
            maxLines = 1
        )
        Spacer(Modifier.weight(1f))
        Box(
            Modifier
                .width(BAR_WIDTH)
                .height(5.dp)
                .background(colors.label.copy(alpha = 0.09f), CircleShape)
        ) {
            if (total > 0 && done > 0) {
                Box(
                    Modifier
                        .width(BAR_WIDTH * (done.toFloat() / total))
                        .height(5.dp)
                        .background(colors.green, CircleShape)
                )
            }
        }
        if (expanded != null) DisclosureChevron(Modifier.rotate(if (expanded) 90f else 0f))
    }
}
