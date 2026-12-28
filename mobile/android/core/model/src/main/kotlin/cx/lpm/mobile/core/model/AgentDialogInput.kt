package cx.lpm.mobile.core.model

private val refusal = Regex("^(?:no|deny)\\b", RegexOption.IGNORE_CASE)

/** The most an answer in the person's own words may hold. */
const val MAX_ANSWER_CHARS = 1_000

/** Whether the Mac would turn [text] down for its length, counted as it types it. */
fun isAnswerTooLong(text: String): Boolean {
    if (text.length <= MAX_ANSWER_CHARS) return false
    val typed = text.lineSequence().map { it.trim() }.filter { it.isNotEmpty() }.joinToString("\n")
    return typed.codePointCount(0, typed.length) > MAX_ANSWER_CHARS
}

/** An own choice added in a pick-many question, which goes once its box is sent empty. */
val AgentDialogOption.clears: Boolean get() = checked != null && !text.isNullOrBlank()

internal fun packed(text: String): String = text.filterNot(Char::isWhitespace)

/** Whether its box holds [text]: the terminal's rows don't tell a line's end from a wrap. */
fun AgentDialogOption.holds(text: String): Boolean = packed(this.text.orEmpty()) == packed(text)

/** A no: the agent waits to hear what to do instead. */
val AgentDialogOption.refuses: Boolean get() = refusal.containsMatchIn(label)

/**
 * The box Tab opens on this option, one that [AgentDialogOption.amends]: picked, it answers
 * with the option and what's written in it, for [agent] (the desktop's amendBox).
 */
fun AgentDialogOption.amendBox(agent: String): AgentDialogOption = copy(
    label = if (refuses) {
        "No, and tell $agent what to do differently"
    } else {
        "Yes, and tell $agent what to do next"
    },
    description = "",
    typed = true,
    input = true,
    text = ""
)

/** The boxes this permission prompt's yes and no open, in option order. */
fun AgentDialog.amendBoxes(agent: String): List<AgentDialogOption> =
    options.filter { it.amends }.map { it.amendBox(agent) }

/**
 * The text box a message sent while this question waits answers: the highlighted one, else
 * the first; null when it has none, and Enter would pick the highlighted answer.
 */
fun AgentDialog.answerBox(): AgentDialogOption? {
    val boxes = options.filter { it.input }
    return boxes.firstOrNull { it.selected } ?: boxes.firstOrNull()
}
