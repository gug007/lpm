package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AUTOMATION_WAITING_LABEL
import cx.lpm.mobile.core.model.AutomationHistoryEntry
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationMachine
import cx.lpm.mobile.core.model.copyHold
import cx.lpm.mobile.core.model.isStopping
import cx.lpm.mobile.core.model.lastRunWasTurnedAway

/** The colors a job's state and a run's result are drawn in. */
enum class AutomationTone { Green, Red, Orange, Blue, Secondary }

/** Why a job that can't run can't. */
fun automationInvalidText(job: AutomationJob): String = job.error.ifEmpty { "Invalid automation" }

/**
 * What a job's row says under its name: broken, running, off, why its last run
 * failed, or when it runs next.
 */
fun automationStatusText(
    job: AutomationJob,
    now: AutomationClock,
    machines: List<AutomationMachine> = emptyList()
): String {
    if (!job.valid) return automationInvalidText(job)
    job.asks.firstOrNull()?.let {
        val n = job.asks.size
        val waiting = if (n > 1) "$n questions waiting" else AUTOMATION_WAITING_LABEL
        return "$waiting · ${it.summary}"
    }
    if (job.running) return "Running"
    if (!job.enabled) return "Off · ${automationScheduleText(job)}"
    if (automationLastRunTrouble(job) != null) return automationFailureText(job)
    if (job.isPaused(now)) return "${automationScheduleText(job)} · Paused"
    val next = AutomationNextRun.of(job, machines, now) ?: return automationScheduleText(job)
    return listOfNotNull(automationScheduleText(job), next.skipsText(), next.inList())
        .joinToString(" · ")
}

fun automationStatusTone(job: AutomationJob): AutomationTone = when {
    !job.valid -> AutomationTone.Red
    job.ask != null -> AutomationTone.Orange
    job.running -> AutomationTone.Blue
    !job.enabled || job.lastRunWasTurnedAway -> AutomationTone.Secondary
    else -> automationLastRunTone(job)
}

/** How the last run ended, once its own check has had a say. */
fun automationLastRunLabel(job: AutomationJob): String =
    if (automationLastRunTrouble(job) == AutomationStanding.ChecksFailed) {
        AUTOMATION_CHECKS_FAILED_LABEL
    } else {
        automationResultLabel(job.lastResult)
    }

fun automationLastRunTone(job: AutomationJob): AutomationTone =
    if (automationLastRunTrouble(job) != null) {
        AutomationTone.Red
    } else {
        automationResultTone(job.lastResult)
    }

fun automationResultTone(result: String): AutomationTone = when (result) {
    "completed", "found-work" -> AutomationTone.Green

    in automationFailedResults -> AutomationTone.Red

    "skipped-overlap", "skipped-pending-copy", "skipped-capacity", "skipped-ci-rounds",
    "skipped-review-rounds", "pending-window"
    ->
        AutomationTone.Orange

    else -> AutomationTone.Secondary
}

fun automationResultLabel(result: String): String = when (result) {
    "nothing-to-do" -> "Nothing to do"
    "found-work" -> "Found work"
    "completed" -> "Done"
    "error" -> "Problem during the run"
    "canceled" -> "Stopped"
    "timed-out" -> "Stopped — ran too long"
    "context-full" -> "Conversation full"
    "skipped-overlap" -> "Skipped — still running"
    "skipped-pending-copy" -> "Skipped — the last run's copy was still there"
    "skipped-capacity" -> "Waiting — other automations were running"
    "skipped-ci-rounds" -> "Skipped — CI still fails"
    "skipped-review-rounds" -> "Skipped — only bots reviewed"
    "pending-window" -> "Waiting for the app window"
    else -> result.ifEmpty { "No runs yet" }
}

/**
 * What a finished run is called once its own check has had a say. "Done" alone says
 * the agent exited, not that it did what it was asked.
 */
fun automationEntryLabel(entry: AutomationHistoryEntry): String {
    if (entry.waiting) return AUTOMATION_WAITING_LABEL
    if (entry.onAnswer) {
        return if (entry.result ==
            "completed"
        ) {
            "Answered"
        } else {
            "Answer didn't go through"
        }
    }
    val base = automationResultLabel(entry.result)
    val verified = entry.verified
    if (entry.result != "completed" || verified == null) return base
    return if (verified) "$base — checks passed" else "$base — checks failed"
}

/**
 * The list row's line under the name, with the count of what's waiting in front of
 * it, since that is why the row is at the top of the list.
 */
fun automationRowStatusText(
    job: AutomationJob,
    now: AutomationClock,
    machines: List<AutomationMachine> = emptyList()
): String {
    val status = automationStatusText(job, now, machines)
    if (job.unread <= 0 || job.running) return status
    val count = if (job.unread > MAX_COUNTED) "9+" else "${job.unread}"
    val noun = if (job.unread == 1) "message" else "messages"
    return "$count new $noun · $status"
}

/**
 * The one line that answers "what is this doing right now" when not running, on
 * [project]'s page.
 */
fun automationPillText(
    job: AutomationJob,
    now: AutomationClock,
    project: String = job.runProject,
    machines: List<AutomationMachine> = emptyList()
): String = when {
    !job.valid -> "Can't run"

    job.ask != null -> AUTOMATION_WAITING_LABEL

    job.isStopping -> "Stopping…"

    job.running -> "Running"

    !job.enabled -> "Off"

    job.copyHold(project) != null -> "On hold"

    job.isPaused(now, project) -> "Paused"

    else -> AutomationNextRun.of(job, machines, now)?.let { "Next run ${it.relative()}" }
        ?: if (job.scheduleMode == "event" || job.nextFireAt != null) {
            automationScheduleText(job)
        } else {
            "No run scheduled"
        }
}

fun automationPillTone(
    job: AutomationJob,
    now: AutomationClock,
    project: String = job.runProject
): AutomationTone = when {
    !job.valid -> AutomationTone.Red
    job.ask != null -> AutomationTone.Orange
    job.isStopping -> AutomationTone.Secondary
    job.running -> AutomationTone.Blue
    !job.enabled || job.copyHold(project) != null -> AutomationTone.Orange
    job.isPaused(now, project) -> AutomationTone.Orange
    job.nextFireAt == null -> AutomationTone.Secondary
    else -> AutomationTone.Green
}

/**
 * A run's tone once a question it asked still waits for an answer, and a finished
 * run whose checks failed is a failure.
 */
fun automationEntryTone(entry: AutomationHistoryEntry): AutomationTone = when {
    entry.waiting -> AutomationTone.Orange
    entry.checkFailed -> AutomationTone.Red
    else -> automationResultTone(entry.result)
}

private const val MAX_COUNTED = 9

/** A question's first line, which is what it asks, and whatever it goes on to explain. */
fun automationAskParts(text: String): Pair<String, String> {
    val end = text.indexOf('\n')
    if (end < 0) return text to ""
    return text.substring(0, end) to text.substring(end).trim()
}
