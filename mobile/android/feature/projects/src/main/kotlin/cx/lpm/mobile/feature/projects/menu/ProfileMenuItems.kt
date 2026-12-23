package cx.lpm.mobile.feature.projects.menu

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.model.EVERY_SERVICE
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.offersEveryService
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * The profiles a project can start with, the running one ticked and, while it's
 * stopped, the one Start runs next marked.
 */
@Composable
internal fun ProfileMenuItems(project: Project, onStart: (profile: String) -> Unit) {
    if (project.offersEveryService) {
        ProfileMenuItem(
            project = project,
            title = stringResource(ProjectsR.string.menu_all_services),
            profile = EVERY_SERVICE,
            onStart = onStart
        )
    }
    project.profiles.forEach { ProfileMenuItem(project, it.name, it.name, onStart) }
}

@Composable
private fun ProfileMenuItem(
    project: Project,
    title: String,
    profile: String,
    onStart: (profile: String) -> Unit
) {
    ContextMenuItem(
        title = title,
        onClick = { onStart(profile) },
        icon = if (project.running && project.activeProfile == profile) {
            painterResource(R.drawable.ic_check)
        } else {
            null
        },
        subtitle = if (!project.running && project.lastProfile == profile) {
            stringResource(ProjectsR.string.menu_last_used)
        } else {
            null
        }
    )
}
