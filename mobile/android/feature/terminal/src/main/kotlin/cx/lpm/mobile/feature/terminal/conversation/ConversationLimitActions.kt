package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationLimitMove
import cx.lpm.mobile.feature.terminal.R

/** What can be done on the same account. */
@Immutable
internal class ConversationLimitInstead(val label: String, val run: () -> Unit)

/**
 * A failed request's next steps, as the desktop's error card offers them (iOS
 * `ConversationLimitActions`): [instead] and Show Terminal. Where it stopped at a usage
 * limit and the tab can [move], Continue on the account with the most room comes in place
 * of [instead], or beside it with [always], with the Mac's other accounts. With [resets] it
 * can go on by itself at the reset too, which the limit bar offers when no account has room.
 */
@Composable
internal fun ConversationLimitActions(
    move: ConversationLimitMove?,
    actions: ConversationActions,
    instead: ConversationLimitInstead,
    modifier: Modifier = Modifier,
    always: Boolean = false,
    resets: Boolean = false
) {
    val haptics = LocalHapticFeedback.current
    val secondary = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
    FlowRow(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        val offer = move?.offer
        if (offer != null) {
            CapsuleButton(
                text = stringResource(R.string.conversation_continue_on, offer.label),
                onClick = {
                    if (actions.onMoveAccount(offer)) {
                        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    }
                }
            )
        }
        if (resets && offer != null) {
            actions.limitStop()?.let {
                ConversationLimitReset(it, actions.onContinueAtReset, actions.onCancelContinue)
            }
        }
        if (offer == null || always) {
            CapsuleButton(text = instead.label, onClick = instead.run)
        }
        if (move != null) {
            actions.accountChoices?.let { choices ->
                OtherAccount { choices(move.term) }
            }
        }
        LinkButton(
            text = stringResource(R.string.conversation_show_terminal),
            onClick = actions.onShowTerminal,
            color = LpmTheme.colors.secondaryLabel,
            textStyle = secondary
        )
    }
}

@Composable
private fun OtherAccount(choices: @Composable ColumnScope.() -> Unit) {
    var open by remember { mutableStateOf(false) }
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val color = LpmTheme.colors.secondaryLabel
    Box {
        Row(
            Modifier
                .clickableTarget(
                    target,
                    interaction,
                    enabled = true,
                    role = Role.Button,
                    onClick = { open = true }
                )
                .alpha(if (pressed) 0.3f else 1f),
            horizontalArrangement = Arrangement.spacedBy(3.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = stringResource(R.string.conversation_other_account),
                style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
                color = color
            )
            Box(Modifier.size(width = 9.dp, height = 6.dp), contentAlignment = Alignment.Center) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_keyboard_arrow_down),
                    contentDescription = null,
                    tint = color,
                    modifier = Modifier.requiredSize(17.dp)
                )
            }
        }
        ContextMenu(expanded = open, onDismissRequest = { open = false }, content = choices)
    }
}
