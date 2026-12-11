package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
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
import cx.lpm.mobile.core.model.ConversationLimitMove
import cx.lpm.mobile.feature.terminal.R

/**
 * A turn the plan's limit stopped only until it resets (iOS `ConversationLimitWait`):
 * Claude waits, and then goes on by itself. It can be told not to, or go on now on another
 * account ([move]), as the desktop's card offers. [text]: Claude's line for the limit it
 * hit. [at]: when Claude goes on by itself, "at 4am"; null once it did.
 */
@Composable
internal fun ConversationLimitWait(
    text: String,
    at: String?,
    move: ConversationLimitMove?,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    Column(
        modifier
            .fillMaxWidth()
            .background(colors.blue.copy(alpha = 0.09f), RoundedCornerShape(10.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_schedule),
                contentDescription = null,
                tint = colors.blue,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = if (at != null) {
                    stringResource(R.string.conversation_limit_waits, at)
                } else {
                    stringResource(R.string.conversation_limit_resumed)
                },
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
        }
        SelectionContainer {
            Text(text = text, style = LpmTheme.typography.footnote, color = colors.secondaryLabel)
        }
        if (at != null) {
            Next(move, actions, Modifier.padding(top = 4.dp))
        }
    }
}

@Composable
private fun Next(
    move: ConversationLimitMove?,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val stay = stringResource(R.string.conversation_dont_continue)
    if (move != null) {
        ConversationLimitActions(
            move,
            actions,
            ConversationLimitInstead(stay, actions.onDontContinue),
            modifier,
            always = true
        )
        return
    }
    Row(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        CapsuleButton(text = stay, onClick = actions.onDontContinue)
        LinkButton(
            text = stringResource(R.string.conversation_show_terminal),
            onClick = actions.onShowTerminal,
            color = LpmTheme.colors.secondaryLabel,
            textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
        )
    }
}
