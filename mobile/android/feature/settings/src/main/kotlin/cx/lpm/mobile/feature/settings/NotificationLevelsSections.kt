package cx.lpm.mobile.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.prefs.NotificationPrefs
import cx.lpm.mobile.core.data.prefs.ProjectNotifyLevel
import cx.lpm.mobile.core.data.push.QuietHours
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.TimeOfDayRow
import cx.lpm.mobile.core.designsystem.component.ToggleRow
import cx.lpm.mobile.core.model.Project

private val ProjectNotifyLevel.label: Int
    get() = when (this) {
        ProjectNotifyLevel.All -> R.string.notify_level_all
        ProjectNotifyLevel.Waiting -> R.string.notify_level_waiting
        ProjectNotifyLevel.Off -> R.string.notify_level_off
    }

/** The active Mac's projects, each with how much of it this phone hears. */
@Composable
internal fun ProjectLevelsSection(
    projects: List<Project>,
    prefs: NotificationPrefs,
    onChange: ((NotificationPrefs) -> NotificationPrefs) -> Unit
) {
    val listed = projects.filterNot { it.isDuplicate }
    if (listed.isEmpty()) return
    FormSection(
        header = stringResource(R.string.notify_projects),
        dimmed = !prefs.enabled,
        footer = { FooterText(stringResource(R.string.notify_projects_footer)) }
    ) {
        listed.forEach { project ->
            val labels = ProjectNotifyLevel.entries.associateWith { stringResource(it.label) }
            PickerRow(
                title = project.label.ifEmpty { project.name },
                options = ProjectNotifyLevel.entries,
                selected = prefs.level(project.name),
                onSelect = { picked -> onChange { it.withLevel(project.name, picked) } },
                optionLabel = { labels.getValue(it) }
            )
        }
    }
}

/** Hours in which notifications arrive without a sound or a heads-up. */
@Composable
internal fun QuietHoursSection(
    prefs: NotificationPrefs,
    onChange: ((NotificationPrefs) -> NotificationPrefs) -> Unit
) {
    val quiet = prefs.quiet
    val on = prefs.enabled
    val update = { change: (
        QuietHours
    ) -> QuietHours ->
        onChange { it.copy(quiet = change(it.quiet)) }
    }
    FormSection(
        dimmed = !on,
        footer = { FooterText(stringResource(R.string.notify_quiet_footer)) }
    ) {
        ToggleRow(
            title = stringResource(R.string.notify_quiet),
            checked = quiet.enabled,
            onCheckedChange = { v -> update { it.copy(enabled = v) } },
            enabled = on
        )
        if (quiet.enabled) {
            QuietTimeRow(stringResource(R.string.notify_quiet_from), quiet.start) { m ->
                update { it.copy(start = m) }
            }
            QuietTimeRow(stringResource(R.string.notify_quiet_to), quiet.end) { m ->
                update { it.copy(end = m) }
            }
            ToggleRow(
                title = stringResource(R.string.notify_quiet_waiting),
                checked = quiet.letWaitingThrough,
                onCheckedChange = { v -> update { it.copy(letWaitingThrough = v) } },
                enabled = on
            )
        }
    }
}

@Composable
private fun QuietTimeRow(title: String, minutes: Int, onChange: (Int) -> Unit) {
    TimeOfDayRow(
        title = title,
        minutes = minutes,
        onChange = onChange,
        confirmLabel = stringResource(R.string.notify_quiet_ok),
        dismissLabel = stringResource(R.string.notify_quiet_cancel)
    )
}
