package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ClosingQuestion
import cx.lpm.mobile.core.ui.R as UiR
import cx.lpm.mobile.feature.terminal.R

/**
 * The question a reply ends on, in a line over the composer: the reply asks it whole, so
 * this only names it, beside the answers it offers, which go as they are. The composer
 * takes any other. While the agent waits at its own input, how long it has ([since]) and
 * how its terminal's [screen] ends, a tap away. iOS `ConversationAskQuestion`, the
 * desktop's ConversationAskQuestion.
 */
@Composable
internal fun ConversationAskQuestion(
    agent: String,
    since: Long?,
    question: ClosingQuestion,
    /** Null once the agent finished. */
    screen: List<String>?,
    onSend: (String) -> Boolean,
    onAnswer: () -> Unit,
    onShowTerminal: () -> Unit,
    modifier: Modifier = Modifier
) {
    val style = LpmTheme.typography.footnote
    var showsScreen by rememberSaveable { mutableStateOf(false) }
    var sent by rememberSaveable { mutableStateOf(false) }
    if (sent) {
        Text(
            text = stringResource(UiR.string.ui_agent_ask_sent),
            modifier = modifier,
            style = style,
            color = LpmTheme.colors.secondaryLabel
        )
        return
    }
    val label = stringResource(R.string.conversation_ask_question_of, agent)
    Column(
        modifier
            .semantics { contentDescription = label }
            .askFrame(vertical = 9.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        ConversationAskLine(
            asks = { Asks(question, since) },
            answers = { Answers(question, { if (onSend(it)) sent = true }, onAnswer) },
            toggle = screen?.let {
                { ConversationScreenToggle(showsScreen) { showsScreen = !showsScreen } }
            }
        )
        if (showsScreen && screen != null) {
            if (screen.isNotEmpty()) ConversationScreenTail(screen)
            LinkButton(
                text = stringResource(R.string.conversation_ask_answer_terminal),
                onClick = onShowTerminal,
                textStyle = style.copy(fontWeight = FontWeight.Medium)
            )
        }
    }
}

@Composable
private fun Asks(question: ClosingQuestion, since: Long?) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ConversationAskDot()
        Text(
            text = question.short,
            modifier = Modifier
                .weight(1f, fill = false)
                .semantics { contentDescription = question.question },
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = LpmTheme.colors.label,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        if (since != null) ConversationAskWait(since)
    }
}

@Composable
private fun Answers(question: ClosingQuestion, onPick: (String) -> Unit, onAnswer: () -> Unit) {
    val style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium)
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        for (option in question.options) {
            CapsuleButton(
                text = option,
                onClick = { onPick(option) },
                color = LpmTheme.colors.label,
                textStyle = style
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
            textStyle = style
        )
    }
}

/** The card a question sits on in a conversation. */
@Composable
internal fun Modifier.askFrame(vertical: Dp = 12.dp): Modifier {
    val colors = LpmTheme.colors
    val shape = RoundedCornerShape(14.dp)
    return fillMaxWidth()
        .background(colors.label.copy(alpha = 0.04f), shape)
        .border(1.dp, colors.orange.copy(alpha = 0.32f), shape)
        .padding(horizontal = 12.dp, vertical = vertical)
}
