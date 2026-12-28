package cx.lpm.mobile.core.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.ui.graphics.Color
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

private val CapShape = RoundedCornerShape(6.dp)

/**
 * What the terminal's keys do to a question, as buttons: a form's previous and next
 * question, the preview of the answer above or below, the note, and cancel (the
 * desktop's ConversationAskKeys, for a phone without them).
 */
@Composable
internal fun AgentAskControls(
    dialog: AgentDialog,
    enabled: Boolean,
    onAct: (AgentFormAction) -> Unit,
    onNote: () -> Unit,
    modifier: Modifier = Modifier
) {
    FlowRow(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        if (dialog.tabs != null) {
            KeyGroup(stringResource(R.string.ui_agent_ask_question_hint)) {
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
            }
        }
        if (dialog.preview != null) {
            KeyGroup(stringResource(R.string.ui_agent_ask_preview_hint)) {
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
            }
        }
        if (dialog.note != null) {
            Labeled(
                DesignR.drawable.ic_edit_square,
                stringResource(R.string.ui_agent_ask_note),
                stringResource(R.string.ui_agent_ask_write_note),
                enabled,
                onClick = onNote
            )
        }
        Labeled(
            DesignR.drawable.ic_close,
            stringResource(R.string.ui_cancel),
            stringResource(
                if (dialog.tabs == null) {
                    R.string.ui_agent_ask_cancel_question
                } else {
                    R.string.ui_agent_ask_cancel_questions
                }
            ),
            enabled,
            onClick = { onAct(AgentFormAction.Cancel) }
        )
    }
}

/** A pair of keys, then the word for what they move through. */
@Composable
private fun KeyGroup(does: String, caps: @Composable () -> Unit) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        caps()
        Text(
            does,
            Modifier.padding(start = 2.dp),
            LpmTheme.colors.secondaryLabel,
            style = LpmTheme.typography.caption1
        )
    }
}

/** A key as an icon on its faint fill, named for what it does. */
@Composable
private fun Cap(@DrawableRes icon: Int, name: String, enabled: Boolean, onClick: () -> Unit) {
    Key(enabled, onClick, labeled = false, name = name) { ink ->
        Icon(painterResource(icon), null, Modifier.size(15.dp), tint = ink)
    }
}

/** A key with its word beside its icon, and a [hint] for what a tap does. */
@Composable
private fun Labeled(
    @DrawableRes icon: Int,
    label: String,
    hint: String,
    enabled: Boolean,
    onClick: () -> Unit
) {
    Key(enabled, onClick, labeled = true, hint = hint) { ink ->
        Row(
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(painterResource(icon), null, Modifier.size(15.dp), tint = ink)
            Text(
                label,
                color = ink,
                style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.Medium)
            )
        }
    }
}

@Composable
private fun Key(
    enabled: Boolean,
    onClick: () -> Unit,
    labeled: Boolean,
    name: String? = null,
    hint: String? = null,
    content: @Composable (Color) -> Unit
) {
    val colors = LpmTheme.colors
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    Box(
        modifier = Modifier
            .clickableTarget(
                target,
                interaction,
                enabled,
                Role.Button,
                onClick,
                onClickLabel = hint
            )
            .then(if (name != null) Modifier.semantics { contentDescription = name } else Modifier)
            .alpha(
                when {
                    !enabled -> 0.5f
                    pressed -> 0.7f
                    else -> 1f
                }
            )
            .background(colors.label.copy(alpha = if (pressed) 0.16f else 0.09f), CapShape)
            .then(
                if (labeled) {
                    Modifier
                        .height(28.dp)
                        .padding(horizontal = 10.dp)
                } else {
                    Modifier.size(width = 32.dp, height = 28.dp)
                }
            ),
        contentAlignment = Alignment.Center
    ) {
        content(colors.secondaryLabel)
    }
}
