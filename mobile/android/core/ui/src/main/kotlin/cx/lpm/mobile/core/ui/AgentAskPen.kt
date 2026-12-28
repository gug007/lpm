package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogOption

/**
 * Joined to a permission prompt's yes or no: the same answer with words for the agent, as
 * Tab amends it in the terminal (the desktop's ConversationAskPen). [box] is picked as a
 * text box is, and [hint] says where it's written. [on], the answer it's joined to is the
 * one filled.
 */
@Composable
internal fun AgentAskPen(
    box: AgentDialogOption,
    on: Boolean,
    writing: Boolean,
    enabled: Boolean,
    hint: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val haptics = LocalHapticFeedback.current
    val ground = when {
        on -> colors.orange
        writing -> colors.label.copy(alpha = 0.1f)
        else -> colors.label.copy(alpha = 0.025f)
    }
    val ring = if (on) AskOptionTone.ink.copy(alpha = 0.25f) else colors.label.copy(alpha = 0.12f)
    Box(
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
            .semantics {
                contentDescription = box.label
                selected = writing
            }
            .alpha(if (enabled) 1f else 0.5f)
            .width(44.dp)
            .fillMaxHeight()
            .background(ground, AskOptionTone.end)
            .border(1.dp, ring, AskOptionTone.end),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_edit),
            contentDescription = null,
            tint = if (on) AskOptionTone.ink else colors.secondaryLabel,
            modifier = Modifier.size(16.dp)
        )
    }
}
