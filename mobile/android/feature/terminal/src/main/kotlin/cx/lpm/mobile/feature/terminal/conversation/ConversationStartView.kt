package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListCard
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentSession
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.ui.resume.ResumeSessionRow
import cx.lpm.mobile.feature.terminal.R

/**
 * A chat with nothing in it yet (iOS `ConversationStartView`, the desktop's
 * ConversationStart): the project's last few conversations, to pick one up instead, and its
 * next to-dos, to start this one with.
 */
@Composable
internal fun ConversationStartView(
    start: ConversationStart,
    onOpen: ((AgentSession) -> Unit)?,
    onTodo: (Todo) -> Unit,
    modifier: Modifier = Modifier
) {
    val recent = if (onOpen != null) start.recent else emptyList()
    if (recent.isEmpty() && start.todos.isEmpty()) {
        ConversationEmpty(modifier)
        return
    }
    val colors = LpmTheme.colors
    Column(
        modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp)
            .readable(),
        verticalArrangement = Arrangement.spacedBy(24.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                text = stringResource(R.string.conversation_empty),
                style = LpmTheme.typography.title3.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
            Text(
                text = stringResource(R.string.conversation_empty_detail),
                style = LpmTheme.typography.subheadline,
                color = colors.secondaryLabel
            )
        }
        if (onOpen != null && recent.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                StartTitle(stringResource(R.string.conversation_start_recent))
                ListCard {
                    recent.forEach { row ->
                        ResumeSessionRow(row, onOpen = { onOpen(row.session) })
                    }
                }
            }
        }
        if (start.todos.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                StartTitle(stringResource(R.string.conversation_start_todos))
                val hint = stringResource(R.string.conversation_start_todo_hint)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    start.todos.forEach { todo ->
                        Text(
                            text = todo.title,
                            style = LpmTheme.typography.subheadline,
                            color = colors.label,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier
                                .clip(CircleShape)
                                .background(colors.label.copy(alpha = CHIP_WASH))
                                .clickable(onClickLabel = hint) { onTodo(todo) }
                                .padding(horizontal = 12.dp, vertical = 7.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun StartTitle(text: String) {
    Text(
        text = text.uppercase(),
        style = LpmTheme.typography.footnote,
        color = LpmTheme.colors.secondaryLabel
    )
}

private const val CHIP_WASH = 0.08f
