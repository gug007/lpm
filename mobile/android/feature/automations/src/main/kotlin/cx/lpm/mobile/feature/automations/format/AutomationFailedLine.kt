package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationHistoryEntry
import cx.lpm.mobile.core.model.LogSeverity

private val wentWrong = setOf("error", "timed-out")

/** Whether the run is a command that went wrong by itself, not one somebody stopped. */
fun automationCommandFailed(entry: AutomationHistoryEntry, runKind: String): Boolean =
    runKind == "cmd" && entry.result in wentWrong

/**
 * What a failed command's run says under its title: the first line it printed that reads as an
 * error, or its last one when none does.
 */
fun automationFailedLine(entry: AutomationHistoryEntry, runKind: String): String? {
    if (!automationCommandFailed(entry, runKind)) return null
    val lines = automationCommandLog(entry.output)?.split('\n') ?: return null
    return (lines.firstOrNull { LogSeverity.of(it) == LogSeverity.ERROR } ?: lines.last()).trim()
}
