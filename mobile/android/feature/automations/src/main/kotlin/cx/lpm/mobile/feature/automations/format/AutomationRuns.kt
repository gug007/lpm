package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationLiveRun
import cx.lpm.mobile.core.model.AutomationRunHere

/** "Running" under a minute, then "Running — 4m" and "Running — 1h 12m". */
fun automationRunningFor(since: Long?, now: Long): String = "Running" + elapsed(since, now)

private fun elapsed(since: Long?, now: Long): String {
    val mins = (now - (since ?: now)) / SECS_IN_MINUTE
    return when {
        mins <= 0 -> ""
        mins < MINS_IN_HOUR -> " — ${mins}m"
        else -> " — ${mins / MINS_IN_HOUR}h ${mins % MINS_IN_HOUR}m"
    }
}

private fun moreProjects(n: Int): String = "$n more ${if (n == 1) "project" else "projects"}"

/**
 * What a project's page calls the runs going now: the one here first, and where else it
 * runs.
 */
fun automationRunsTitle(
    project: String,
    runs: List<AutomationLiveRun>,
    now: Long,
    label: (String) -> String
): String {
    val here = runs.firstOrNull { it.project == project }
    val others = runs.filter { it.project != project && !it.stopping }
    return when {
        here?.stopping == true ->
            if (others.isEmpty()) {
                "Stopping…"
            } else {
                "Stopping here, still running in ${moreProjects(others.size)}"
            }

        here != null -> {
            val place = if (others.isEmpty()) "" else " here and in ${moreProjects(others.size)}"
            "Running$place${elapsed(here.since, now)}"
        }

        others.isEmpty() -> "Stopping…"

        else -> {
            val place =
                if (others.size == 1) label(others[0].project) else "${others.size} other projects"
            "Running in $place${elapsed(others.mapNotNull { it.since }.minOrNull(), now)}"
        }
    }
}

/** The Stop that reaches every run going, or the only one left to stop. */
data class AutomationStopChoice(
    val label: String,
    /** The one project it stops the run in; null is every project. */
    val project: String? = null,
    val disabled: Boolean = false
)

/** Null from an older Mac, which doesn't say where the automation runs. */
fun automationStopChoice(
    job: AutomationJob,
    project: String,
    label: (String) -> String
): AutomationStopChoice? {
    val runs = job.liveRuns
    if (!job.running || runs.isNullOrEmpty()) return null
    val going = runs.filter { !it.stopping }
    val first = going.firstOrNull() ?: return AutomationStopChoice(
        label = if (runs.size > 1) "Stop all ${runs.size}" else "Stop",
        disabled = true
    )
    if (going.size > 1) return AutomationStopChoice("Stop all ${going.size}")
    return AutomationStopChoice(
        label = if (first.project == project) "Stop" else "Stop in ${label(first.project)}",
        project = first.project
    )
}

/** What a stop pressed while the project is still being copied comes to. */
fun automationStoppingNote(here: AutomationRunHere, runKind: String): String? {
    if (!here.stopping || here.step != "copy") return null
    val worker = when (runKind) {
        "cmd" -> "command"
        "action" -> "action"
        else -> "agent"
    }
    return "It ends as soon as the project is copied. The $worker won't start."
}

/** What started the run, at its page's top: "Run started 09:00 · CI failed on main". */
fun automationRunStartText(here: AutomationRunHere, now: AutomationClock): String? {
    val since = here.since?.takeIf { it > 0 } ?: return null
    val by = here.run?.startedBy.orEmpty()
    return "Run started ${now.time(since)}" + if (by.isEmpty()) "" else " · $by"
}

/** What a live run is doing or where it is, above what it has said so far. */
fun automationRunPlaceText(here: AutomationRunHere): String? = when (here.step) {
    "check" -> "Checking for work…"
    "copy" -> "Copying the project…"
    else -> here.inName.takeIf { it.isNotEmpty() }?.let { "Working in $it" }
}

/** Why a finished run's page takes no reply now: the run going is another one. */
fun automationOtherRunTitle(run: AutomationLiveRun): String =
    if (run.follows == null) "A newer run is going." else "A reply to another run is going."

/** When the reply box opens again: shorter than the desktop's words, to fit one line. */
fun automationOtherRunHint(run: AutomationLiveRun): String = if (run.follows == null) {
    "Reply when the newer run ends"
} else {
    "Reply when the other reply ends"
}

private const val SECS_IN_MINUTE = 60L
private const val MINS_IN_HOUR = 60L
