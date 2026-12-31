package cx.lpm.mobile.feature.projects.menu

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSectionHeader
import cx.lpm.mobile.core.designsystem.component.ContextMenuSubmenu
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ChatModelChoice
import cx.lpm.mobile.core.model.ChatModelOption
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * The model and level a chat's agent runs on, a submenu of the "…" menu under its Mode, and
 * the ones a pick there switches it to, as the desktop's model menu lists them (iOS
 * `ConversationModelMenu`).
 */
@Composable
internal fun ChatModelSubmenu(choice: ChatModelChoice) {
    val running = choice.running
    ContextMenuSubmenu(
        title = stringResource(ProjectsR.string.menu_model),
        icon = painterResource(R.drawable.ic_memory),
        subtitle = when {
            choice.switching -> stringResource(ProjectsR.string.menu_mode_switching)

            else -> running.summary.ifEmpty {
                stringResource(ProjectsR.string.menu_model_not_reported)
            }
        },
        enabled = choice.enabled
    ) {
        ContextMenuSectionHeader(stringResource(ProjectsR.string.menu_model))
        running.models.forEach { Option(it, running.model, choice.onPickModel) }
        if (running.more.isNotEmpty()) {
            ContextMenuSubmenu(title = stringResource(ProjectsR.string.menu_model_more)) {
                running.more.forEach { Option(it, running.model, choice.onPickModel) }
            }
        }
        if (running.efforts.isNotEmpty()) {
            ContextMenuDivider()
            ContextMenuSectionHeader(stringResource(ProjectsR.string.menu_model_level))
            running.efforts.forEach { Option(it, running.effort, choice.onPickLevel) }
        }
        if (running.cli == "codex") {
            ContextMenuDivider()
            Text(
                text = stringResource(ProjectsR.string.menu_model_codex_default),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 28.dp, end = 27.dp, bottom = 10.dp)
            )
        }
    }
}

@Composable
private fun Option(option: ChatModelOption, running: String, onPick: (String) -> Unit) {
    val on = option.value == running
    ContextMenuItem(
        title = option.label,
        onClick = { onPick(option.value) },
        icon = if (on) painterResource(R.drawable.ic_check) else null,
        iconDescription = if (on) stringResource(ProjectsR.string.auto_pull_selected) else null
    )
}
