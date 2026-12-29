package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AUTOMATION_SKIPPED_FOR_COPY
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.copyHold
import cx.lpm.mobile.core.model.runHere

private val stoppedShort = setOf("canceled", "error", "timed-out")

/**
 * Whether [thread] is the newest run and can be offered another go: it went wrong, or
 * somebody stopped it. One turned away while the last run's copy waits isn't a newer run,
 * and neither is an answer's command.
 */
fun automationOffersRunAgain(threads: List<AutomationThread>, thread: AutomationThread): Boolean {
    val newest = threads.lastOrNull {
        !it.root.onAnswer && it.root.result != AUTOMATION_SKIPPED_FOR_COPY
    }
    val run = thread.root
    return newest?.id == thread.id && (run.result in stoppedShort || run.checkFailed)
}

/** Why it can't start right now, if it can't. */
fun automationRunAgainBlocked(job: AutomationJob, project: String): String? = when {
    job.runHere(project).running -> "It's already running"

    !job.valid -> "Fix its settings first"

    job.asks.any { it.holdsJob && (it.project.isEmpty() || it.project == project) } ->
        "Answer or skip its question first"

    job.copyHold(project) != null -> "Remove the last run's copy first"

    !job.enabled -> "Turn it on to run it"

    else -> null
}
