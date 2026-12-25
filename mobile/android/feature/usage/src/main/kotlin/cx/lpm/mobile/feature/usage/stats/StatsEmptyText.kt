package cx.lpm.mobile.feature.usage.stats

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.usage.ALL_MACHINES
import cx.lpm.mobile.core.data.usage.EarlierUsage
import cx.lpm.mobile.core.data.usage.LOCAL_MACHINE
import cx.lpm.mobile.core.model.UsageMachine
import cx.lpm.mobile.feature.usage.R
import java.time.LocalDate

/**
 * What the Stats screen says of a period with no usage in it, in the desktop's words
 * (iOS `StatsEmptyText`). [action] is what the button to the longer period says; null
 * without one.
 */
internal data class StatsEmptyText(val title: String, val body: String, val action: String? = null)

@Composable
internal fun statsEmptyText(
    days: Int,
    machine: String,
    machines: List<UsageMachine>,
    earlier: EarlierUsage.Answer,
    today: LocalDate
): StatsEmptyText {
    val place = projectsWhere(machine, machines)
    if (days == 0 || earlier == EarlierUsage.Answer.Never) {
        val picked = machine != ALL_MACHINES && machine != LOCAL_MACHINE
        return StatsEmptyText(
            title = stringResource(
                if (picked) R.string.stats_empty_never_title else R.string.stats_empty_title
            ),
            body = stringResource(
                R.string.stats_empty_text,
                if (picked) place else stringResource(R.string.stats_empty_one_local)
            )
        )
    }
    val since = if (days == 1) {
        stringResource(R.string.stats_empty_midnight)
    } else {
        today.minusDays(days - 1L).monthDayLabel()
    }
    val title = if (days == 1) {
        stringResource(R.string.stats_empty_today)
    } else {
        stringResource(R.string.stats_empty_days, days)
    }
    val quiet = stringResource(R.string.stats_empty_since, place, since)
    if (earlier !is EarlierUsage.Answer.Period) return StatsEmptyText(title, quiet)
    return StatsEmptyText(
        title = title,
        body = stringResource(R.string.stats_empty_earlier, quiet),
        action = if (earlier.days == 0) {
            stringResource(R.string.stats_empty_see_all)
        } else {
            stringResource(R.string.stats_empty_see_days, earlier.days)
        }
    )
}

@Composable
private fun projectsWhere(machine: String, machines: List<UsageMachine>): String = when {
    machine == LOCAL_MACHINE || machines.size < 2 ->
        stringResource(R.string.stats_empty_local_projects)

    machine == ALL_MACHINES ->
        stringResource(R.string.stats_empty_projects_on, countedMachines(machines))

    else -> stringResource(
        R.string.stats_empty_projects_at,
        machines.firstOrNull { it.id == machine }?.name
            ?: stringResource(R.string.stats_empty_that_computer)
    )
}

/** "3 Macs", or "2 of your 3 Macs" while one can't be counted. */
@Composable
private fun countedMachines(machines: List<UsageMachine>): String {
    val counted = machines.count { it.isCounted }
    val all = machinesCount(machines, machines.size)
    return if (counted ==
        machines.size
    ) {
        all
    } else {
        stringResource(R.string.stats_empty_some_of, counted, all)
    }
}
