package cx.lpm.mobile.feature.projects.list

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.feature.projects.R

/**
 * A project last seen on a computer that isn't connected. It only shows that the project is
 * there: nothing about it is live, and it can't be opened.
 */
@Composable
internal fun AwayProjectRow(project: Project, modifier: Modifier = Modifier) {
    val label = stringResource(R.string.row_not_connected, project.label)
    ListRow(
        modifier = modifier.clearAndSetSemantics { contentDescription = label },
        leading = {
            StatusDot(
                color = LpmTheme.colors.secondaryLabel,
                modifier = Modifier.alpha(DIMMED),
                hollow = true
            )
        },
        leadingSlot = ListDefaults.DotSlot
    ) {
        Text(
            text = project.label,
            style = LpmTheme.typography.body,
            color = LpmTheme.colors.secondaryLabel,
            modifier = Modifier.weight(1f).alpha(DIMMED)
        )
    }
}

private const val DIMMED = 0.65f
