package cx.lpm.mobile.feature.projects.detail

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ListSectionSpacing
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * A project whose files named nothing to run got a placeholder service (iOS
 * `NoServicesSection`): says so, and offers to add a service or keep the project for
 * terminals only.
 */
@Composable
fun NoServicesSection(
    onAddService: () -> Unit,
    onJustTerminals: () -> Unit,
    removing: Boolean,
    modifier: Modifier = Modifier
) {
    ListSection(modifier = modifier, spacing = ListSectionSpacing.Compact) {
        ListRow(verticalPadding = 12.dp) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_search),
                        contentDescription = null,
                        tint = LpmTheme.colors.secondaryLabel,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = stringResource(ProjectsR.string.no_services_title),
                        style = LpmTheme.typography.body.copy(fontWeight = FontWeight.SemiBold),
                        color = LpmTheme.colors.label
                    )
                }
                Text(
                    text = stringResource(ProjectsR.string.no_services_message),
                    style = LpmTheme.typography.subheadline,
                    color = LpmTheme.colors.secondaryLabel
                )
                Row(
                    Modifier.padding(top = 2.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    CapsuleButton(
                        text = stringResource(ProjectsR.string.service_add_title),
                        onClick = onAddService,
                        prominent = true
                    )
                    CapsuleButton(
                        text = stringResource(ProjectsR.string.no_services_just_terminals),
                        onClick = onJustTerminals,
                        enabled = !removing
                    )
                }
            }
        }
    }
}
