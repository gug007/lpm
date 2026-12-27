package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTodo
import cx.lpm.mobile.feature.terminal.R

/**
 * One to-do: a green check and struck through once done, a blue dot and bold while the
 * agent is on it, a hollow ring until then.
 */
@Composable
internal fun ConversationTodoLine(todo: ConversationTodo) {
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
