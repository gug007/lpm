package cx.lpm.mobile.feature.usage.stats

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.feature.usage.R

/**
 * The Stats screen's projects (iOS `StatsProjectsCard`): a project's copies are part of its
 * row and listed on a tap, and the ones no longer in lpm share the last row.
 */
@Composable
internal fun StatsProjectsCard(
    rows: List<UsageProjectRow>,
    days: Int,
    projectLabels: Map<String, String>,
    modifier: Modifier = Modifier
) {
    var unfolded by rememberSaveable { mutableStateOf(emptyList<String>()) }
    SectionCard(stringResource(R.string.stats_top_projects), modifier.animateContentSize()) {
        if (rows.isEmpty()) {
            EmptyRow(stringResource(R.string.stats_nothing_in, usagePeriodLabel(days)))
            return@SectionCard
        }
        val maxTokens = maxOf(1L, rows.maxOf { it.tokens })
        val name = { row: UsageProjectRow ->
            projectLabels[row.key]?.ifEmpty { null } ?: row.label
        }
        val share = { row: UsageProjectRow -> row.tokens.toDouble() / maxTokens }
        val (removed, projects) = rows.partition { it.isRemoved }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            projects.take(PROJECTS_CAP).forEach { row ->
                val open = row.key in unfolded
                StatsProjectRow(
                    row = row,
                    name = name(row),
                    share = share(row),
                    unfolded = open,
                    onUnfold = { unfolded = if (open) unfolded - row.key else unfolded + row.key }
                )
                if (open) {
                    row.copies.forEach {
                        StatsProjectRow(it, name(it), share(it), Modifier.padding(start = 16.dp))
                    }
                }
            }
            if (projects.size > PROJECTS_CAP) {
                val more = projects.size - PROJECTS_CAP
                Caption(pluralStringResource(R.plurals.stats_more, more, more))
            }
            removed.forEach {
                StatsProjectRow(it, stringResource(R.string.stats_removed_projects), share(it))
            }
        }
    }
}

private const val PROJECTS_CAP = 8
