package cx.lpm.mobile.feature.projects.remove

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmSwitch
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.OnlyHere
import cx.lpm.mobile.feature.projects.R

/**
 * Removing a worktree's folder without the branch lpm made for it. [keeper] is what the
 * project it was made from is called.
 */
@Composable
internal fun KeepBranchSection(
    only: OnlyHere,
    keeper: String,
    keeps: Boolean,
    onChange: (Boolean) -> Unit
) {
    val title = stringResource(R.string.project_remove_keep_branch)
    ListSection(footer = branchNote(only, keeper, keeps)) {
        ListRow {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(title, style = LpmTheme.typography.body)
                Text(
                    only.branch.orEmpty(),
                    style = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace),
                    color = LpmTheme.colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.MiddleEllipsis
                )
            }
            Spacer(Modifier.width(8.dp))
            LpmSwitch(
                checked = keeps,
                onCheckedChange = onChange,
                contentDescription = title,
                modifier = Modifier.offset(x = 2.dp)
            )
        }
    }
}
