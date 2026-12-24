package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ClosingQuestion
import cx.lpm.mobile.feature.terminal.R

/** A reply's question folded to its line, which a tap opens again. */
@Composable
internal fun ConversationAskQuestionFold(
    agent: String,
    since: Long?,
    question: ClosingQuestion,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier
) {
    val label = stringResource(R.string.conversation_ask_unfold, agent, question.short)
    Row(
        modifier
            .clip(RoundedCornerShape(14.dp))
            .clickable(role = Role.Button, onClick = onOpen)
            .clearAndSetSemantics {
                contentDescription = label
                role = Role.Button
                onClick {
                    onOpen()
                    true
                }
            }
            .askFrame(vertical = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ConversationAskDot()
        Text(
            text = question.short,
            modifier = Modifier.weight(1f, fill = false),
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = LpmTheme.colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        if (since != null) ConversationAskWait(since)
        Spacer(Modifier.weight(1f))
        Icon(
            painterResource(DesignR.drawable.ic_chevron_right),
            contentDescription = null,
            modifier = Modifier.size(16.dp),
            tint = LpmTheme.colors.secondaryLabel
        )
    }
}
