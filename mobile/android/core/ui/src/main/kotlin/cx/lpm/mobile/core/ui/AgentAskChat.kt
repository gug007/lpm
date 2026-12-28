package cx.lpm.mobile.core.ui

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogOption

/**
 * "Chat about this", which answers nothing: a quiet way out under the answers (the
 * desktop's ConversationAskChat). [hint] says what a tap does.
 */
@Composable
internal fun AgentAskChat(
    option: AgentDialogOption,
    hint: String,
    sending: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val haptics = LocalHapticFeedback.current
    val tint = if (option.selected) colors.orange else colors.secondaryLabel
    Row(
        modifier = modifier
            .clickableTarget(
                remember { TouchTarget() },
                remember { MutableInteractionSource() },
                enabled = enabled,
                role = Role.Button,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onClick()
                },
                onClickLabel = hint
            )
            .alpha(if (enabled || sending) 1f else 0.5f)
            .heightIn(min = 28.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (sending) {
            ActivityIndicator(size = ActivityIndicatorSize.Small)
        } else {
            Icon(
                painter = painterResource(DesignR.drawable.ic_chat_bubble),
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(15.dp)
            )
        }
        Text(
            text = stringResource(R.string.ui_agent_ask_chat_instead, option.label),
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium),
            color = tint
        )
    }
}
