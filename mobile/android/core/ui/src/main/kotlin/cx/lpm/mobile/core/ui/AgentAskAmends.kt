package cx.lpm.mobile.core.ui

import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogOption

private val AmendShape = RoundedCornerShape(8.dp)

/**
 * A permission prompt's yes and no with words for the agent, as Tab amends them in the
 * terminal (the desktop's ConversationAskAmends): each of [boxes] is picked as a text box
 * is, written in the message box below when [inComposer], else in a field in the card.
 */
@Composable
internal fun AgentAskAmends(
    boxes: List<AgentDialogOption>,
    enabled: Boolean,
    inComposer: Boolean,
    onPick: (AgentDialogOption) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    FlowRow(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = stringResource(R.string.ui_agent_ask_amend_lead),
            style = LpmTheme.typography.footnote,
            color = colors.secondaryLabel
        )
        boxes.forEach { box ->
            key(box.key) {
                AmendButton(
                    label = box.label,
                    hint = hint(box, writes = true, inConversation = true, inComposer = inComposer),
                    enabled = enabled,
                    onClick = { onPick(box) }
                )
            }
        }
    }
}

@Composable
private fun AmendButton(label: String, hint: String, enabled: Boolean, onClick: () -> Unit) {
    val colors = LpmTheme.colors
    val haptics = LocalHapticFeedback.current
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    Row(
        modifier = Modifier
            .clickableTarget(
                remember { TouchTarget() },
                interaction,
                enabled = enabled,
                role = Role.Button,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onClick()
                },
                onClickLabel = hint
            )
            .alpha(
                when {
                    !enabled -> 0.45f
                    pressed -> 0.6f
                    else -> 1f
                }
            )
            .border(1.dp, colors.label.copy(alpha = 0.12f), AmendShape)
            .heightIn(min = 32.dp)
            .padding(horizontal = 10.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_edit),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(13.dp)
        )
        Text(
            text = label,
            style = LpmTheme.typography.footnote,
            color = colors.label
        )
    }
}
