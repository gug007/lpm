package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationMachine
import cx.lpm.mobile.core.model.pauseNow

/** What a new automation does next, for the notice that it was made. */
fun automationCreatedText(
    job: AutomationJob?,
    known: List<AutomationMachine>,
    now: AutomationClock
): String {
    if (job == null) return "Created"
    val pause = job.pauseNow(now.now.epochSecond)
    return when {
        job.scheduleMode == "manual" -> "Created. Runs only when you start it."

        pause != null -> {
            val until = pause.untilText(now)
            "Created. Automations are paused${if (until.isEmpty()) "" else " $until"}."
        }

        job.scheduleMode == "event" -> {
            val schedule = automationScheduleText(job).replaceFirstChar { it.lowercaseChar() }
            "Created. Runs $schedule."
        }

        else -> AutomationNextRun.of(job, known, now)
            ?.let { "Created. First run ${automationDayInSentence(it.onClock())}." }
            ?: "Created"
    }
}

/** "today at 9:00 AM": a day's name keeps its capital, "Today" and "Tomorrow" don't. */
internal fun automationDayInSentence(whenText: String): String =
    if (whenText.startsWith("Today") || whenText.startsWith("Tomorrow")) {
        whenText.replaceFirstChar { it.lowercaseChar() }
    } else {
        whenText
    }
