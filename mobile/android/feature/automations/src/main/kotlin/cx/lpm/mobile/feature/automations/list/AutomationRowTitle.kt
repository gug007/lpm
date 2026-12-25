package cx.lpm.mobile.feature.automations.list

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.CapsuleTag
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R as AutomationsR

/**
 * An automation's name, then where it runs and whether it lives in the repo. The name is
 * what people look for, so when they don't all fit on a line the rest goes under it, and
 * a name too long for a line of its own takes two.
 */
@Composable
internal fun AutomationRowTitle(row: AutomationRowUi, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val inRepo = row.job.source == "repo"
    FlowRow(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = row.job.displayName,
            style = LpmTheme.typography.body.copy(
                fontWeight = if (row.unread) FontWeight.SemiBold else FontWeight.Medium
            ),
            color = if (row.off) colors.secondaryLabel else colors.label,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        if (row.scope.isNotEmpty() || inRepo) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (row.scope.isNotEmpty()) {
                    CapsuleTag(text = row.scope, modifier = Modifier.weight(1f, fill = false))
                }
                if (inRepo) {
                    Text(
                        text = stringResource(AutomationsR.string.row_in_repo),
                        style = LpmTheme.typography.caption2,
                        color = colors.tertiaryLabel,
                        maxLines = 1
                    )
                }
            }
        }
    }
}
