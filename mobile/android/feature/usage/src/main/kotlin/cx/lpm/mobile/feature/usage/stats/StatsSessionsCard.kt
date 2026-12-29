package cx.lpm.mobile.feature.usage.stats

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.usage.LOCAL_MACHINE
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.UsageSession
import cx.lpm.mobile.feature.usage.R

/** The Stats screen's latest sessions, each with what it used and cost. */
@Composable
internal fun StatsSessionsCard(
    sessions: List<UsageSession>,
    days: Int,
    now: Long,
    projectLabels: Map<String, String>,
    machineNames: Map<String, String>,
    modifier: Modifier = Modifier
) {
    SectionCard(stringResource(R.string.stats_recent_sessions), modifier) {
        if (sessions.isEmpty()) {
            EmptyRow(stringResource(R.string.stats_nothing_in, usagePeriodLabel(days)))
            return@SectionCard
        }
        Column {
            sessions.take(SESSIONS_CAP).forEachIndexed { index, session ->
                if (index > 0) {
                    HorizontalDivider(
                        thickness = Dp.Hairline,
                        color = LpmTheme.colors.separator
                    )
                }
                // Another computer's project keeps its id.
                val local = session.machine == null || session.machine == LOCAL_MACHINE
                StatsSessionRow(
                    session,
                    removedProjectName(session.project)
                        ?: projectLabels[session.project]?.takeIf { local }?.ifEmpty { null }
                        ?: session.project,
                    now,
                    session.machine?.let(machineNames::get),
                    Modifier.padding(vertical = 8.dp)
                )
            }
        }
    }
}

private const val SESSIONS_CAP = 10
