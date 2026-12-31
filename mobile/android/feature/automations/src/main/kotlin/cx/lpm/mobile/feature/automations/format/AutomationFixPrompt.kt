package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationHistoryEntry
import cx.lpm.mobile.core.model.AutomationJob

/** The lines of a run's output an agent is given. */
private const val FIX_LINES = 100

/**
 * Whether an agent can take the run on: a command that went wrong, had something to say, and
 * hasn't run again since.
 */
fun automationOffersFix(
    job: AutomationJob,
    threads: List<AutomationThread>,
    thread: AutomationThread
): Boolean = automationCommandFailed(thread.root, job.runKind) &&
    automationIsCommandOutput(thread.root, job.runKind) &&
    automationOffersRunAgain(threads, thread)

/**
 * What an agent asked to fix a failed command is told: the automation, its command and what it
 * printed.
 */
fun automationFixPrompt(job: AutomationJob, entry: AutomationHistoryEntry): String {
    val timedOut = entry.result == "timed-out"
    val how = if (timedOut) "it was stopped because it ran too long" else "it failed"
    val lines = automationCommandLog(entry.output).orEmpty().split('\n')
    val said = if (lines.size > FIX_LINES) {
        "The last $FIX_LINES lines it printed:"
    } else {
        "What it printed:"
    }
    return listOf(
        "The “${job.displayName}” automation runs `${job.summary}` in this project, and $how. $said",
        "```\n${lines.takeLast(FIX_LINES).joinToString("\n")}\n```",
        "Find the cause and fix it."
    ).joinToString("\n\n")
}
