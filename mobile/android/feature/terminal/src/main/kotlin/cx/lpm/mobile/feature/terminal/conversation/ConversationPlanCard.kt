package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTodo
import cx.lpm.mobile.feature.terminal.R

private val BAR_WIDTH = 60.dp

/**
 * An agent's to-do list: what's done, what it's on, and what's left. Once every item is
 * done the list has nothing left to tell, so it folds to its line.
 */
@Composable
internal fun ConversationPlanCard(todos: List<ConversationTodo>, modifier: Modifier = Modifier) {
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
        if (!finished || expanded) todos.forEach { TodoLine(it) }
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
    val semantics = if (expanded == null) {
        Modifier.clearAndSetSemantics {
            contentDescription = spoken
            heading()
        }
    } else {
        Modifier
            .clickable(
                interactionSource = null,
                indication = null,
                role = Role.Button,
                onClick = onToggle
            )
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

/**
 * One to-do: a green check and struck through once done, a blue dot and bold while the
 * agent is on it, a hollow ring until then.
 */
@Composable
private fun TodoLine(todo: ConversationTodo) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.subheadline
    val done = todo.state == ConversationTodo.State.Done
    val state = stringResource(
        when (todo.state) {
            ConversationTodo.State.Done -> R.string.conversation_todo_done
            ConversationTodo.State.Active -> R.string.conversation_todo_active
            ConversationTodo.State.Pending -> R.string.conversation_todo_pending
        }
    )
    val firstLine = with(LocalDensity.current) { style.lineHeight.toDp() }
    Row(
        Modifier
            .fillMaxWidth()
            .clearAndSetSemantics {
                contentDescription = todo.text
                stateDescription = state
            },
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Box(Modifier.width(14.dp).height(firstLine), contentAlignment = Alignment.Center) {
            when (todo.state) {
                ConversationTodo.State.Done -> Icon(
                    painter = painterResource(DesignR.drawable.ic_check),
                    contentDescription = null,
                    tint = colors.green,
                    modifier = Modifier.requiredSize(16.dp)
                )

                ConversationTodo.State.Active -> Box(
                    Modifier.size(7.dp).background(colors.blue, CircleShape)
                )

                ConversationTodo.State.Pending -> Box(
                    Modifier.size(9.dp).border(1.5.dp, colors.tertiaryLabel, CircleShape)
                )
            }
        }
        Text(
            text = todo.text,
            modifier = Modifier.weight(1f),
            style = style.copy(
                fontWeight = if (todo.state == ConversationTodo.State.Active) {
                    FontWeight.SemiBold
                } else {
                    FontWeight.Normal
                },
                textDecoration = if (done) TextDecoration.LineThrough else null
            ),
            color = if (done) colors.tertiaryLabel else colors.label
        )
    }
}
