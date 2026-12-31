package cx.lpm.mobile.feature.projects.list

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.prefs.ProjectNotifyLevel
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSubmenu
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * How much of a project this phone hears, the same choice as Settings › Notifications.
 * Off with [enabled] false: the phone hears nothing until notifications are on there.
 */
@Composable
internal fun NotifyLevelSubmenu(
    level: ProjectNotifyLevel,
    enabled: Boolean,
    onPick: (ProjectNotifyLevel) -> Unit
) {
    ContextMenuSubmenu(
        title = stringResource(ProjectsR.string.row_notifications),
        icon = painterResource(R.drawable.ic_notifications),
        enabled = enabled
    ) {
        ProjectNotifyLevel.entries.forEach { choice ->
            val on = choice == level
            ContextMenuItem(
                title = stringResource(choice.label),
                onClick = { onPick(choice) },
                icon = if (on) painterResource(R.drawable.ic_check) else null,
                iconDescription = if (on) {
                    stringResource(ProjectsR.string.auto_pull_selected)
                } else {
                    null
                }
            )
        }
    }
}

private val ProjectNotifyLevel.label: Int
    get() = when (this) {
        ProjectNotifyLevel.All -> ProjectsR.string.row_notifications_all
        ProjectNotifyLevel.Waiting -> ProjectsR.string.row_notifications_waiting
        ProjectNotifyLevel.Off -> ProjectsR.string.row_notifications_off
    }
