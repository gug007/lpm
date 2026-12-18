package cx.lpm.mobile.feature.projects.menu

import androidx.annotation.DrawableRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSubmenu
import cx.lpm.mobile.core.model.AgentModeChoice
import cx.lpm.mobile.core.model.AgentModeOption
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * The mode a chat's agent is in, a submenu of the "…" menu, and the ones a pick there
 * switches it to (iOS `ConversationModeMenu`).
 */
@Composable
internal fun AgentModeSubmenu(choice: AgentModeChoice) {
    val mode = choice.mode
    ContextMenuSubmenu(
        title = stringResource(ProjectsR.string.menu_mode),
        icon = painterResource(mode.now.icon),
        subtitle = if (choice.switching) {
            stringResource(ProjectsR.string.menu_mode_switching)
        } else {
            mode.now.label
        },
        enabled = choice.ready && !choice.switching && mode.choices.isNotEmpty()
    ) {
        mode.choices.forEach { option ->
            ContextMenuItem(
                title = option.label,
                onClick = { if (option != mode.now) choice.onPick(option) },
                icon = painterResource(if (option == mode.now) R.drawable.ic_check else option.icon)
            )
        }
    }
}

private val AgentModeOption.icon: Int
    @DrawableRes get() = when (value) {
        "plan" -> R.drawable.ic_checklist
        "acceptEdits" -> R.drawable.ic_edit
        "default" -> R.drawable.ic_back_hand
        "auto" -> R.drawable.ic_auto_fix_high
        else -> R.drawable.ic_gpp_maybe
    }
