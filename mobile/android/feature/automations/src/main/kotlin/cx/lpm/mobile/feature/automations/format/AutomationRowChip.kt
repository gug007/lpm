package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationAsk
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.automationAskDeadlineShort

const val AUTOMATION_CHECKS_FAILED_LABEL = "Checks failed"

/**
 * What a list row needs from you, as the desktop list marks it: a question waiting
 * ("Needs you"), a failed last run, or a job that can't run. A tinted word goes ahead
 * of the line, which stays in the body color; an automation that's off has none.
 */
data class AutomationRowChip(
    val label: String,
    val tone: AutomationTone,
    val text: String,
    /** The question that decides itself in time, for [deadline]. */
    val ask: AutomationAsk? = null
) {
    /** What a question does by itself, and when, for the clock it's read at. */
    fun deadline(nowSecs: Long): String =
        ask?.let { automationAskDeadlineShort(it, nowSecs) }.orEmpty()
}

fun automationRowChip(job: AutomationJob, now: AutomationClock): AutomationRowChip? {
    if (job.valid && !job.enabled) return null
    return when (automationStanding(job)) {
        AutomationStanding.CantRun ->
            AutomationRowChip("Can't run", AutomationTone.Red, automationInvalidText(job))

        AutomationStanding.NeedsYou -> AutomationRowChip(
            label = if (job.asks.size > 1) "${job.asks.size} questions" else "Needs you",
            tone = AutomationTone.Orange,
            text = job.asks.first().summary,
            ask = job.asks.first().takeIf { it.expiresAt != null }
        )

        AutomationStanding.ChecksFailed -> AutomationRowChip(
            job.failedStreak?.label ?: AUTOMATION_CHECKS_FAILED_LABEL,
            AutomationTone.Red,
            automationFailingText(job, automationChecksFailedText(job), now)
        )

        AutomationStanding.Failed -> AutomationRowChip(
            job.failedStreak?.label ?: "Failed",
            AutomationTone.Red,
            automationFailingText(job, automationFailureText(job), now)
        )

        null -> null
    }
}

/**
 * One that keeps failing starts with when it last worked, in place of how the newest
 * failure went.
 */
private fun automationFailingText(job: AutomationJob, only: String, now: AutomationClock): String {
    val worked = job.failedStreak?.workedText(now) ?: return only
    val failed = automationLastRunTrouble(job) == AutomationStanding.Failed
    val reason = if (failed) automationNoteLine(job.lastNote) else ""
    return "$worked · ${reason.ifEmpty { only }}"
}
