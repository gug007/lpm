package cx.lpm.mobile.feature.usage.stats

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.usage.ALL_MACHINES
import cx.lpm.mobile.core.data.usage.EarlierUsage
import cx.lpm.mobile.core.data.usage.LOCAL_MACHINE
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.model.AgentStats
import cx.lpm.mobile.core.model.usageModelRows
import cx.lpm.mobile.core.navigation.StatsKey
import cx.lpm.mobile.feature.usage.R
import cx.lpm.mobile.feature.usage.recap.WeeklyRecapEntryRow
import cx.lpm.mobile.feature.usage.ui.ErrorCard
import cx.lpm.mobile.feature.usage.ui.UsageScaffold

/** The Stats screen wired to its ViewModel: it loads as it opens and lets go as it closes. */
@Composable
fun StatsRoute(
    key: StatsKey,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    onOpenRecap: () -> Unit = {},
    viewModel: StatsViewModel = hiltViewModel<StatsViewModel, StatsViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    DisposableEffect(viewModel) {
        viewModel.open()
        onDispose { viewModel.close() }
    }
    StatsScreen(
        state = state,
        onBack = onBack,
        onRefresh = viewModel::refresh,
        onSelect = viewModel::select,
        onPickMachine = viewModel::pickMachine,
        onRetry = viewModel::retry,
        onOpenRecap = onOpenRecap,
        modifier = modifier
    )
}

/**
 * Agent token usage, as the desktop Stats page shows it: a period picker over four
 * summary tiles, the activity chart, the provider, model and project breakdowns,
 * recent sessions and a privacy note. With another computer paired, the bar's menu
 * picks whose usage: one computer's, or all of them added together.
 */
@Composable
fun StatsScreen(
    state: StatsUiState,
    onBack: () -> Unit,
    onRefresh: suspend () -> Unit,
    onSelect: (Int) -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
    onPickMachine: (String) -> Unit = {},
    onOpenRecap: () -> Unit = {}
) {
    UsageScaffold(
        title = stringResource(R.string.stats_title),
        onBack = onBack,
        onRefresh = onRefresh,
        modifier = modifier,
        trailing = if (state.machines.size > 1) {
            { StatsMachineMenu(state.machines, state.machine, onPickMachine) }
        } else {
            null
        }
    ) {
        if (state.recapAvailable) WeeklyRecapEntryRow(onOpenRecap)
        SegmentedControl(
            options = listOf(
                stringResource(R.string.stats_period_today),
                stringResource(R.string.stats_period_7),
                stringResource(R.string.stats_period_30),
                stringResource(R.string.stats_period_all)
            ),
            selectedIndex = EarlierUsage.Periods.indexOf(state.days),
            onSelect = { onSelect(EarlierUsage.Periods[it]) }
        )
        when (val body = state.body) {
            StatsBody.Loading -> StatsLoadingSkeleton()

            is StatsBody.Failed -> ErrorCard(
                title = stringResource(R.string.stats_error_title),
                message = body.message,
                onRetry = onRetry
            )

            is StatsBody.Loaded -> {
                val alpha by animateFloatAsState(
                    if (body.dimmed) 0.6f else 1f,
                    tween(200),
                    label = "dim"
                )
                LoadedStats(body.stats, state, onSelect, Modifier.alpha(alpha))
            }
        }
    }
}

@Composable
private fun LoadedStats(
    stats: AgentStats,
    state: StatsUiState,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (stats.totals.totalTokens == 0L) {
            // The numbers' own period: they stay up, dimmed, while another one loads.
            StatsEmptyCard(
                text = statsEmptyText(
                    stats.days,
                    state.machine,
                    stats.machines,
                    state.earlier,
                    state.today
                ),
                earlier = state.earlier,
                onOpenPeriod = onSelect
            )
        } else {
            LoadedCards(stats, state)
        }
        StatsFooter(
            totalFiles = stats.sources.sumOf { it.files },
            machine = state.machine,
            machines = stats.machines
        )
    }
}

@Composable
private fun ColumnScope.LoadedCards(stats: AgentStats, state: StatsUiState) {
    val days = state.days
    val models = remember(stats) { usageModelRows(stats.models) }
    StatsSummaryTiles(stats, days, models.size)
    val activity = remember(stats, days) { UsageActivity.of(stats, days) }
    if (activity != null) {
        key(days, state.machine) { StatsActivityCard(activity) }
    }
    ProviderBreakdownCard(stats.providers, stats.totals.totalTokens)
    if (models.isNotEmpty()) StatsModelsCard(models)
    // One paired computer's stats name its projects by its own ids.
    val labels = if (state.machine == ALL_MACHINES ||
        state.machine == LOCAL_MACHINE
    ) {
        state.projectLabels
    } else {
        emptyMap()
    }
    val projects = remember(stats) { usageProjectRows(stats.projects, stats.copies) }
    StatsProjectsCard(projects, days, labels)
    StatsSessionsCard(
        stats.recentSessions,
        days,
        state.now,
        labels,
        stats.machines.associate { it.id to it.name }
    )
}
