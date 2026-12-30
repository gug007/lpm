package cx.lpm.mobile.feature.usage.stats

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.usage.R

/** One project of the Stats screen, or the removed ones together with their names under it. */
@Composable
internal fun StatsProjectRow(
    row: UsageProjectRow,
    name: String,
    /** Of the longest bar. */
    share: Double,
    modifier: Modifier = Modifier,
    unfolded: Boolean = false,
    onUnfold: (() -> Unit)? = null
) {
    val colors = LpmTheme.colors
    Column(modifier, verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    name,
                    style = StatsMedium,
                    color = if (row.isRemoved) colors.secondaryLabel else colors.label,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                if (row.isRemoved) {
                    Spacer(Modifier.width(8.dp))
                    Text(
                        "${row.copies.size}",
                        style = LpmTheme.typography.subheadline,
                        color = colors.secondaryLabel
                    )
                } else if (onUnfold != null && row.copies.isNotEmpty()) {
                    Spacer(Modifier.width(8.dp))
                    val count = row.copies.size
                    val hint =
                        if (unfolded) R.string.stats_copies_hide else R.string.stats_copies_list
                    Caption(
                        pluralStringResource(R.plurals.stats_copies, count, count),
                        Modifier.clickable(
                            onClickLabel = stringResource(hint),
                            role = Role.Button,
                            onClick = onUnfold
                        ),
                        maxLines = 1
                    )
                }
            }
            Spacer(Modifier.width(8.dp))
            Text(formatTokenCount(row.tokens), style = StatsFigure)
        }
        ShareBar(share, colors.secondaryLabel)
        val count = sessionCount(row.sessions)
        Caption(
            if (row.isRemoved) {
                val names = row.copies.map { it.label }.sorted().joinToString()
                stringResource(R.string.stats_removed_detail, count, names)
            } else {
                count
            }
        )
    }
}
