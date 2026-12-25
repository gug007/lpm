package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationHistoryEntry

/**
 * What an automation's command printed, as a terminal would leave it: spaces and line
 * breaks as they are, without colors, and a line written over itself as what it said last
 * (iOS `automationCommandLog`). Null when nothing is left of it.
 */
fun automationCommandLog(raw: String): String? {
    val lines = raw.replace("\r\n", "\n").split('\n').map { line ->
        line.trimEnd('\r').substringAfterLast('\r').replace(codes, "").replace(controls, "")
    }
    return lines.dropWhile(String::isBlank).dropLastWhile(String::isBlank)
        .ifEmpty { null }?.joinToString("\n")
}

/** The last few lines of it, for a run that is still going. */
fun automationCommandTail(raw: String, maxLines: Int = TAIL_LINES): String? =
    automationCommandLog(raw)?.split('\n')?.takeLast(maxLines)?.joinToString("\n")

/**
 * Whether the entry holds what a command printed, not an agent's message from before the
 * job ran a command, nor lpm's own words on why it didn't run.
 */
fun automationIsCommandOutput(entry: AutomationHistoryEntry, runKind: String): Boolean {
    val printed = runKind == "cmd" && entry.output.isNotEmpty() && entry.session.isEmpty() &&
        entry.costUsd == null && entry.question.isEmpty() &&
        !entry.result.startsWith("skipped-") && !entry.result.startsWith("pending-")
    if (!printed) return false
    return entry.result != "error" || entry.durationSecs != null || '\n' in entry.output.trim()
}

/**
 * [text] in pieces short enough to draw whole: a `Text` has a widest and a tallest size, so
 * a very long line goes on under itself and a long log is a stack of short ones.
 */
fun automationCommandPieces(text: String, maxWidth: Int = MAX_WIDTH): List<String> =
    text.split('\n')
        .flatMap { if (it.isEmpty()) listOf(it) else it.chunked(maxWidth) }
        .chunked(PIECE_LINES) { it.joinToString("\n") }

private val codes = Regex(
    "\u001B\\[[0-9;:?<=>]*[ -/]*[@-~]|\u001B\\][^\u0007\u001B]*(?:\u0007|\u001B\\\\)?|\u001B[@-_]"
)
private val controls = Regex("[\\p{Cc}&&[^\t]]")
private const val TAIL_LINES = 12
private const val MAX_WIDTH = 400
private const val PIECE_LINES = 100
