package cx.lpm.mobile.feature.terminal.conversation

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSectionHeader
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.model.AgentModeOption
import cx.lpm.mobile.core.model.ConversationMode
import cx.lpm.mobile.feature.terminal.R

/**
 * The mode a chat's agent is in, in its header, and the ones a tap switches it to (iOS
 * `ConversationModeMenu`).
 */
@Composable
internal fun ConversationModeMenu(
    mode: ConversationMode,
    switching: Boolean,
    ready: Boolean,
    onPick: (AgentModeOption) -> Unit,
    modifier: Modifier = Modifier
) {
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        GlassIconButton(
            icon = painterResource(mode.now.icon),
            contentDescription = stringResource(R.string.conversation_mode_now, mode.now.label),
            onClick = { open = true },
            enabled = ready && !switching && mode.choices.isNotEmpty(),
            busy = switching
        )
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            ContextMenuSectionHeader(stringResource(R.string.conversation_mode))
            mode.choices.forEach { choice ->
                ContextMenuItem(
                    title = choice.label,
                    onClick = { onPick(choice) },
                    icon = painterResource(
                        if (choice == mode.now) DesignR.drawable.ic_check else choice.icon
                    )
                )
            }
        }
    }
}

private val AgentModeOption.icon: Int
    @DrawableRes get() = when (value) {
        "plan" -> DesignR.drawable.ic_checklist
        "acceptEdits" -> DesignR.drawable.ic_edit
        "default" -> DesignR.drawable.ic_back_hand
        "auto" -> DesignR.drawable.ic_auto_fix_high
        else -> DesignR.drawable.ic_gpp_maybe
    }
