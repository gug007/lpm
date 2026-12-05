package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ClosingQuestion
import cx.lpm.mobile.feature.terminal.R

/**
 * Under a finished reply that ends on a question: who's waiting on the reader, the
 * answers its words offer, sent as they are, and the way to write another. iOS
 * `ConversationAskedReply`, the desktop's ConversationAskedReply.
 */
@Composable
internal fun ConversationAskedReply(
    agent: String,
    asked: ClosingQuestion,
    onSend: (String) -> Boolean,
    onAnswer: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote
    FlowRow(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            Modifier.padding(end = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painterResource(DesignR.drawable.ic_contact_support),
                contentDescription = null,
                modifier = Modifier.size(16.dp),
                tint = colors.orange
            )
            Text(
                text = stringResource(R.string.conversation_asked_you, agent),
                style = style.copy(fontWeight = FontWeight.SemiBold),
                color = colors.orange
            )
        }
        for (option in asked.options) {
            CapsuleButton(
                text = option,
                onClick = { onSend(option) },
                color = colors.label,
                textStyle = style.copy(fontWeight = FontWeight.Medium)
            )
        }
        val other = if (asked.options.isEmpty()) {
            R.string.conversation_asked_answer
        } else {
            R.string.conversation_asked_other
        }
        LinkButton(
            text = stringResource(other),
            onClick = onAnswer,
            textStyle = style.copy(fontWeight = FontWeight.Medium)
        )
    }
}
