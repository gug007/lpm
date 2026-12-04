package cx.lpm.mobile.core.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentFormAction

private val CapShape = RoundedCornerShape(7.dp)

/**
 * What the desktop card's terminal keys do, as buttons: the previous and next
 * question, the preview above and below, a note, and cancel (the desktop's
 * ConversationAskKeys).
 */
@Composable
internal fun AgentAskControls(
    dialog: AgentDialog,
    enabled: Boolean,
    onAct: (AgentFormAction) -> Unit,
    onNote: () -> Unit,
    modifier: Modifier = Modifier
) {
    val hint = LpmTheme.typography.caption1
    val muted = LpmTheme.colors.secondaryLabel
    FlowRow(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        if (dialog.tabs != null) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Cap(
                    DesignR.drawable.ic_chevron_left,
                    stringResource(R.string.ui_agent_ask_previous_question),
                    enabled,
                    onClick = { onAct(AgentFormAction.Step(-1)) }
                )
                Cap(
                    DesignR.drawable.ic_chevron_right,
                    stringResource(R.string.ui_agent_ask_next_question),
                    enabled,
                    onClick = { onAct(AgentFormAction.Step(1)) }
                )
                Text(
                    stringResource(R.string.ui_agent_ask_switch_question),
                    Modifier.padding(start = 2.dp),
                    muted,
                    style = hint
                )
            }
        }
        if (dialog.preview != null) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Cap(
                    DesignR.drawable.ic_keyboard_arrow_up,
                    stringResource(R.string.ui_agent_ask_preview_above),
                    enabled,
                    onClick = { onAct(AgentFormAction.Move(-1)) }
                )
                Cap(
                    DesignR.drawable.ic_keyboard_arrow_down,
                    stringResource(R.string.ui_agent_ask_preview_below),
                    enabled,
                    onClick = { onAct(AgentFormAction.Move(1)) }
                )
                Text(
                    stringResource(R.string.ui_agent_ask_preview_hint),
                    Modifier.padding(start = 2.dp),
                    muted,
                    style = hint
                )
            }
        }
        if (dialog.note != null) {
            Cap(
                DesignR.drawable.ic_edit,
                stringResource(R.string.ui_agent_ask_note),
                enabled,
                onClick = onNote,
                text = stringResource(R.string.ui_agent_ask_note)
            )
        }
        Cap(
            DesignR.drawable.ic_close,
            stringResource(R.string.ui_agent_ask_cancel_questions),
            enabled,
            onClick = { onAct(AgentFormAction.Cancel) },
            text = stringResource(R.string.ui_cancel)
        )
    }
}

/** One of the controls: an icon, with a word when it needs one, on a key's faint fill. */
@Composable
private fun Cap(
    @DrawableRes icon: Int,
    name: String,
    enabled: Boolean,
    onClick: () -> Unit,
    text: String? = null
) {
    val colors = LpmTheme.colors
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val ink = colors.secondaryLabel
    Box(
        modifier = Modifier
            .clickableTarget(target, interaction, enabled, Role.Button, onClick)
            .semantics { contentDescription = name }
            .alpha(
                when {
                    !enabled -> 0.5f
                    pressed -> 0.7f
                    else -> 1f
                }
            )
            .background(colors.label.copy(alpha = if (pressed) 0.16f else 0.09f), CapShape)
            .defaultMinSize(minWidth = 30.dp, minHeight = 28.dp)
            .padding(horizontal = if (text == null) 4.dp else 8.dp),
        contentAlignment = Alignment.Center
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(painterResource(icon), null, Modifier.size(16.dp), tint = ink)
            if (text != null) {
                Text(
                    text,
                    color = ink,
                    style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.Medium)
                )
            }
        }
    }
}
