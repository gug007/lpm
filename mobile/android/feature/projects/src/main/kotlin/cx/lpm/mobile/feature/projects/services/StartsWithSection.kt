package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R as ProjectsR

/** The profiles a service starts with, in the service editor. */
@Composable
internal fun StartsWithSection(
    draft: ServiceDraft,
    profiles: List<String>,
    runProfile: String?,
    onEdit: ((ServiceDraft) -> ServiceDraft) -> Unit
) {
    ListSection(
        header = stringResource(ProjectsR.string.service_starts_with),
        headerStyle = ListHeaderStyle.Title,
        footer = if (runProfile == null) {
            stringResource(ProjectsR.string.service_starts_with_every)
        } else {
            stringResource(ProjectsR.string.service_starts_with_profile, runProfile)
        }
    ) {
        profiles.forEach { name ->
            val on = name in draft.profiles
            ListRow(
                modifier = Modifier.semantics { selected = on },
                onClick = { onEdit { it.toggleProfile(name) } },
                trailing = {
                    if (on) {
                        Icon(
                            painter = painterResource(R.drawable.ic_check),
                            contentDescription = null,
                            tint = LpmTheme.colors.tint,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                }
            ) {
                Text(name, style = LpmTheme.typography.body, modifier = Modifier.weight(1f))
            }
        }
    }
}
