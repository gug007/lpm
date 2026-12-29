package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationJob

/**
 * What an automation's row has to say, most pressing first: it can't run, it needs you,
 * its last run failed its checks, or its last run failed. The row, the list's order and
 * its filters all read it from here, as the desktop's `jobStanding.ts`.
 */
enum class AutomationStanding { CantRun, NeedsYou, ChecksFailed, Failed }

/** The results a run ends in when it failed; their dot is red. */
val automationFailedResults: Set<String> = setOf("error", "timed-out", "context-full")

/** Whether it has looked, and found nothing, since the last run it recorded. */
fun automationQuietSinceLastRun(job: AutomationJob): Boolean =
    job.quietAt?.let { it > (job.lastRunAt ?: 0) } == true

/**
 * How the last run went wrong; one that has since found nothing to do works again. An older Mac doesn't say how the checks went, so there a
 * finished run counts as a good one.
 */
fun automationLastRunTrouble(job: AutomationJob): AutomationStanding? = when {
    automationQuietSinceLastRun(job) -> null
    job.lastResult == "completed" && job.lastVerified == false -> AutomationStanding.ChecksFailed
    job.lastResult in automationFailedResults -> AutomationStanding.Failed
    else -> null
}

/**
 * A failed last run is news on an automation that is on and not doing anything else
 * right now; one that's off waits for whoever turns it back on.
 */
fun automationStanding(job: AutomationJob): AutomationStanding? = when {
    !job.valid -> AutomationStanding.CantRun
    job.asks.isNotEmpty() -> AutomationStanding.NeedsYou
    job.enabled && !job.running -> automationLastRunTrouble(job)
    else -> null
}

/** A question of the job's waits for your answer: the list's "Needs you" filter keeps it. */
fun automationNeedsAnswer(job: AutomationJob): Boolean =
    automationStanding(job) == AutomationStanding.NeedsYou

/** The list's "Failed" filter: the last run failed, or its checks did, or it can't run. */
fun automationFailed(job: AutomationJob): Boolean = when (automationStanding(job)) {
    null, AutomationStanding.NeedsYou -> false
    else -> true
}

/**
 * Jobs waiting on the user lead the list: first a question to answer, then a setup that
 * can't run and would otherwise sink for want of a last run.
 */
fun automationPressing(job: AutomationJob): Int = when (automationStanding(job)) {
    AutomationStanding.NeedsYou -> 0
    AutomationStanding.CantRun -> 1
    else -> NOT_PRESSING
}

const val NOT_PRESSING = 2

/** What the row waits on the user for, as the button that does it. */
enum class AutomationRowAction { Answer, Fix, Retry }

fun automationRowAction(job: AutomationJob): AutomationRowAction? = when (automationStanding(job)) {
    AutomationStanding.NeedsYou -> AutomationRowAction.Answer
    AutomationStanding.CantRun -> AutomationRowAction.Fix
    AutomationStanding.ChecksFailed, AutomationStanding.Failed -> AutomationRowAction.Retry
    null -> null
}

/**
 * A question holds the runs of the project it was asked in, and so does the copy the
 * last run left there; the job's other projects still run. On a project's page only that
 * project counts.
 */
fun automationHeld(job: AutomationJob, project: String? = null): Boolean {
    if (!job.valid || !job.enabled) return false
    val live = job.runTargets.filter { it !in job.archivedTargets }
    val asked = job.asks.filter { it.holdsJob }
    val copies = job.holds.orEmpty().map { it.project }
    if (live.isEmpty() || (asked.isEmpty() && copies.isEmpty())) return false
    return (project?.let(::listOf) ?: live).all { name ->
        name in copies || asked.any { it.project.isEmpty() || it.project == name }
    }
}

/** Held, with a next run that waits for it. False for a job only you start. */
fun automationOnHold(job: AutomationJob, project: String? = null): Boolean =
    job.scheduleMode != "manual" && automationHeld(job, project)

/** An on-hold job's words where its next run would stand. */
fun automationHoldLabel(job: AutomationJob, project: String? = null): String {
    val asked = job.asks.any {
        it.holdsJob && (project == null || it.project.isEmpty() || it.project == project)
    }
    return if (asked) "On hold until you answer" else "On hold"
}

/** The row's line for a hold: what to do so the job runs again. */
fun automationRowHold(job: AutomationJob, project: String? = null): String? {
    if (job.asks.isNotEmpty()) {
        return automationHoldLabel(job, project).takeIf { automationOnHold(job, project) }
    }
    val copies = job.holds.orEmpty().filter { project == null || it.project == project }
    if (job.running || copies.isEmpty() || !automationHeld(job, project)) return null
    val which = if (copies.size > 1) {
        "the ${copies.size} copies its last runs left"
    } else {
        "${copies.first().copyName}, the last run's copy"
    }
    return "On hold until you remove $which"
}
