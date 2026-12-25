package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationJob
import java.text.BreakIterator

/**
 * The run did its work, but the command that checks it said no: "pnpm test failed after
 * the run · Updated zod to 4.2".
 */
fun automationChecksFailedText(job: AutomationJob): String {
    val command = job.lastVerifyCommand.split(whitespace).filter(String::isNotEmpty)
        .joinToString(" ")
    val check = if (command.isEmpty()) "The check" else automationMiddleCut(command, COMMAND_MAX)
    val note = automationNoteLine(job.lastNote)
    return "$check failed after the run" + if (note.isEmpty()) "" else " · $note"
}

/** Cuts the middle out of a long command so both ends stay readable, as the desktop does. */
fun automationMiddleCut(text: String, max: Int): String {
    val length = text.codePointCount(0, text.length)
    if (length <= max) return text
    val head = ((max - 1) * HEAD_SHARE).toInt()
    val tail = max - 1 - head
    return text.substring(0, text.offsetByCodePoints(0, head)) + "…" +
        text.substring(text.offsetByCodePoints(0, length - tail))
}

/**
 * A failed row says how long the run went and why it stopped, as the desktop does:
 * "Problem during the run after 1m 1s · The check couldn't run: …".
 */
fun automationFailureText(job: AutomationJob): String {
    if (automationLastRunTrouble(job) == AutomationStanding.ChecksFailed) {
        return automationChecksFailedText(job)
    }
    var text = automationResultLabel(job.lastResult)
    job.lastDurationSecs?.takeIf { it > 0 }?.let { text += " after ${automationRunLengthText(it)}" }
    val note = automationNoteLine(job.lastNote)
    return if (note.isEmpty()) text else "$text · $note"
}

/** "12s", "4m", "4m 30s", "1h 12m", "1h" — how long a run took. */
fun automationRunLengthText(secs: Int): String {
    if (secs < SECONDS_IN_MINUTE) return "${maxOf(0, secs)}s"
    val mins = secs / SECONDS_IN_MINUTE
    if (mins < MINUTES_IN_HOUR) {
        val rest = secs % SECONDS_IN_MINUTE
        return if (rest > 0) "${mins}m ${rest}s" else "${mins}m"
    }
    val rest = mins % MINUTES_IN_HOUR
    val hours = mins / MINUTES_IN_HOUR
    return if (rest > 0) "${hours}h ${rest}m" else "${hours}h"
}

/**
 * A run's words on one line: citation markers and code blocks dropped, markdown read as
 * the text it says, and cut at [max] characters.
 */
fun automationNoteLine(text: String, max: Int = NOTE_MAX): String {
    val words = citations.fold(text) { acc, mark -> mark.replace(acc, "") }
    return automationPlainText(words, read = max * READ_AHEAD).truncated(max)
}

private val citations = listOf(
    Regex("[ \\t]*\\uE200[^\\uE201]*\\uE201"),
    Regex("[\\uE200-\\uE2FF]")
)

private val whitespace = Regex("\\s+")

/** Swift's `.whitespaces`: tab and Unicode space separators. */
private fun Char.isSwiftWhitespace() =
    this == '\t' || Character.getType(this) == Character.SPACE_SEPARATOR.toInt()

/** The first [max] characters (grapheme clusters, as Swift counts) and "…" when longer. */
private fun String.truncated(max: Int): String {
    val boundaries = BreakIterator.getCharacterInstance().also { it.setText(this) }
    boundaries.first()
    repeat(max) { if (boundaries.next() == BreakIterator.DONE) return this }
    val end = boundaries.current()
    if (end >= length) return this
    return substring(0, end).trim(Char::isSwiftWhitespace) + "…"
}

private const val NOTE_MAX = 240
private const val READ_AHEAD = 10
private const val COMMAND_MAX = 48
private const val HEAD_SHARE = 0.45
private const val SECONDS_IN_MINUTE = 60
private const val MINUTES_IN_HOUR = 60

const val AUTOMATION_CHECKS_FAILED_LABEL = "Checks failed"

/**
 * What a list row needs from you, as the desktop list marks it: a question waiting
 * ("Needs you"), a failed last run, or a job that can't run. A tinted word goes ahead
 * of the line, which stays in the body color; an automation that's off has none.
 */
data class AutomationRowChip(val label: String, val tone: AutomationTone, val text: String)

fun automationRowChip(job: AutomationJob): AutomationRowChip? {
    if (job.valid && !job.enabled) return null
    return when (automationStanding(job)) {
        AutomationStanding.CantRun ->
            AutomationRowChip("Can't run", AutomationTone.Red, automationInvalidText(job))

        AutomationStanding.NeedsYou -> AutomationRowChip(
            label = if (job.asks.size > 1) "${job.asks.size} questions" else "Needs you",
            tone = AutomationTone.Orange,
            text = job.asks.first().summary
        )

        AutomationStanding.ChecksFailed -> AutomationRowChip(
            AUTOMATION_CHECKS_FAILED_LABEL,
            AutomationTone.Red,
            automationChecksFailedText(job)
        )

        AutomationStanding.Failed ->
            AutomationRowChip("Failed", AutomationTone.Red, automationFailureText(job))

        null -> null
    }
}
