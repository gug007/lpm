package cx.lpm.mobile.feature.automations.detail

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AutomationAsk
import cx.lpm.mobile.core.model.runningRunAsks
import cx.lpm.mobile.feature.automations.R
import cx.lpm.mobile.feature.automations.conversation.AUTOMATION_LIVE_RUN
import cx.lpm.mobile.feature.automations.format.automationRunsTitle
import cx.lpm.mobile.feature.automations.ui.rememberMinuteClock

/**
 * The runs going now (iOS `AutomationLiveSection`): the one here with what it has said
 * lately and how to open it or step in, and where else it runs.
 */
@Composable
fun AutomationLiveSection(
    state: AutomationDetailUiState,
    actions: AutomationDetailActions,
    modifier: Modifier = Modifier,
    askCard: @Composable (AutomationAsk) -> Unit
) {
    val job = state.job ?: return
    val here = state.here
    val runs = job.liveRuns
    val several = (runs?.size ?: 0) > 1
    val takesOver = here.running && !here.stopping && here.takeOverIn.isNotEmpty()
    ListSection(
        modifier = modifier,
        header = stringResource(R.string.detail_live_output),
        headerStyle = ListHeaderStyle.Title,
        footer = if (takesOver) stringResource(R.string.detail_take_over_footer) else null
    ) {
        if (runs != null && (several || !here.running || here.stopping)) {
            val now by rememberMinuteClock()
            ListRow {
                Text(
                    text = automationRunsTitle(state.project, runs, now, state::label),
                    style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium)
                )
            }
        }
        val live = state.live ?: return@ListSection
        state.liveNote?.let {
            LivePlace(it, maxLines = if (here.stopping) Int.MAX_VALUE else 2)
        }
        // Above the output, which grows while the run streams, so it stays put.
        ButtonRow(
            text = stringResource(R.string.detail_open_run),
            onClick = { actions.openRun(state.liveRoot ?: AUTOMATION_LIVE_RUN) }
        )
        if (!here.stopping || live.isNotEmpty()) LiveTail(live, command = job.runKind == "cmd")
        job.runningRunAsks(state.project).forEach { askCard(it) }
        if (takesOver) {
            ButtonRow(
                text = stringResource(R.string.detail_take_over),
                onClick = actions.takeOver,
                enabled = !state.pending
            )
        }
        if (several) {
            ButtonRow(
                text = stringResource(R.string.detail_stop_in, state.label(state.project)),
                onClick = actions.stopHere,
                enabled = !here.stopping && !state.pending,
                destructive = true
            )
        }
    }
}
