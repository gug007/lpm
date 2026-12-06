package cx.lpm.mobile.core.model

private val refusal = Regex("^(?:no|deny)\\b", RegexOption.IGNORE_CASE)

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
