package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ListSectionSpacing
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.RepoConfigError

/** Says why a repo's services and actions are gone, with the way to its file. */
@Composable
fun RepoConfigErrorSection(
    problem: RepoConfigError,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
    spacing: ListSectionSpacing = ListSectionSpacing.Regular
) {
    ListSection(modifier = modifier, spacing = spacing) {
        ListRow(
            leading = {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_error),
                    contentDescription = null,
                    tint = LpmTheme.colors.red,
                    modifier = Modifier.size(22.dp)
                )
            }
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = stringResource(
                        if (problem.actions) {
                            R.string.ui_repo_config_error_services
                        } else {
                            R.string.ui_repo_config_error
                        }
                    ),
                    style = LpmTheme.typography.subheadline
                )
                SelectionContainer {
                    Text(
                        text = problem.error,
                        style = LpmTheme.typography.caption1,
                        color = LpmTheme.colors.secondaryLabel
                    )
                }
            }
        }
        ButtonRow(text = stringResource(R.string.ui_repo_config_open), onClick = onOpen)
    }
}
