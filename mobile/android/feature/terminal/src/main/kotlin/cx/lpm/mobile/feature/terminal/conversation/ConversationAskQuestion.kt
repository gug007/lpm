package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ClosingQuestion
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.ui.R as UiR
import cx.lpm.mobile.feature.terminal.R

/**
 * A waiting agent whose reply ends on a question, with no dialog on its screen: it waits
 * at its own input, so the card asks the question, the answers it offers go as they
 * are, and the composer takes any other. The terminal's [screen] is a tap away. iOS
 * `ConversationAskQuestion`, the desktop's ConversationAskQuestion.
 */
@Composable
internal fun ConversationAskQuestion(
    agent: String,
    since: Long?,
    question: ClosingQuestion,
    screen: List<String>,
    onSend: (String) -> Boolean,
    onAnswer: () -> Unit,
    onShowTerminal: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote
    var showsScreen by rememberSaveable(question.question) { mutableStateOf(false) }
    var sent by rememberSaveable(question.question) { mutableStateOf(false) }
    if (sent) {
        Text(
            text = stringResource(UiR.string.ui_agent_ask_sent),
            modifier = modifier,
            style = style,
            color = colors.secondaryLabel
        )
        return
    }
    val shape = RoundedCornerShape(14.dp)
    Column(
        modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.04f), shape)
            .border(1.dp, colors.orange.copy(alpha = 0.32f), shape)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        ConversationAskHeader(
            agent = agent,
            asking = true,
            since = since,
            onShowTerminal = onShowTerminal,
            screenShown = showsScreen,
            onToggleScreen = { showsScreen = !showsScreen }
        )
        Text(
            text = question.question,
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = colors.label
        )
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.CenterVertically
        ) {
            for (option in question.options) {
                CapsuleButton(
                    text = option,
                    onClick = { if (onSend(option)) sent = true },
                    color = colors.label,
                    textStyle = style.copy(fontWeight = FontWeight.Medium)
                )
            }
            LinkButton(
                text = stringResource(
                    if (question.options.isEmpty()) {
                        R.string.conversation_ask_reply_below
                    } else {
                        R.string.conversation_asked_other
                    }
                ),
                onClick = onAnswer,
                textStyle = style.copy(fontWeight = FontWeight.Medium)
            )
        }
        if (showsScreen) {
            if (screen.isNotEmpty()) ConversationScreenTail(screen)
            LinkButton(
                text = stringResource(R.string.conversation_ask_answer_terminal),
                onClick = onShowTerminal,
                textStyle = style.copy(fontWeight = FontWeight.Medium)
            )
        }
    }
}

/**
 * The question the agent's last reply ends on, while it waits at its own input after
 * it: what the status card puts when there's no dialog on its screen.
 */
internal fun waitingQuestion(state: ConversationUiState): ClosingQuestion? {
    if (state.agent?.state != AgentState.NeedsYou || state.ahead || state.sending.isNotEmpty()) {
        return null
    }
    val reply = state.items.lastOrNull()?.kind as? ConversationItem.Kind.Text ?: return null
    return ClosingQuestion.of(reply.text)
}
