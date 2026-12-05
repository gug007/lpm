package cx.lpm.mobile.core.model

/**
 * What an agent asking for approval wants to do, as the step it waits on says it:
 * the desktop's conversation/ask.ts.
 */
object ConversationAsk {
    private val wants = mapOf(
        "Editing" to "edit",
        "Writing" to "write",
        "Reading" to "read",
        "Fetching" to "fetch",
        "Searching" to "search for",
        "Searching the web" to "search the web for",
        "Using skill" to "use"
    )

    private const val QUESTION_VERB = "Asking"

    /** The live turn's newest call still running: the step the question is about. */
    fun waitingStep(items: List<ConversationItem>): ConversationItem? {
        for (item in items.asReversed()) {
            if (item.startsTurn) return null
            if (item.tool?.state == ConversationTool.State.Running) return item
        }
        return null
    }

    /**
     * The step the question card shows whole: the waiting step, unless it's the agent's
     * own question, which the card already reads off the screen.
     */
    fun askedStep(items: List<ConversationItem>): ConversationItem? =
        waitingStep(items)?.takeUnless { it.tool?.verb == QUESTION_VERB }

    /** "Claude wants to edit deploy.yml", or null when the step doesn't say what it wants approved. */
    fun title(agent: String, tool: ConversationTool?): String? {
        if (tool == null) return null
        if (tool.what == "run") return "$agent wants to run a command"
        val want = wants[tool.verb] ?: return null
        return if (tool.subject.isEmpty()) null else "$agent wants to $want ${tool.subject}"
    }

    private val typeSomething = Regex("^type something\\.?$", RegexOption.IGNORE_CASE)
    private val recommendedTag = Regex("\\s*\\(recommended\\)\\s*$", RegexOption.IGNORE_CASE)

    /** An answer as the card words it, and whether the agent recommends it. */
    data class OptionText(val label: String, val recommended: Boolean)

    /**
     * An answer as the card words it: the "(Recommended)" an agent tags its pick with
     * becomes a badge, and the CLI's "Type something." reads as the choice it is.
     */
    fun optionText(option: AgentDialogOption): OptionText {
        if (option.typed &&
            typeSomething.matches(option.label)
        ) {
            return OptionText("Something else", false)
        }
        val label = option.label.replace(recommendedTag, "")
        return if (label.isNotEmpty() && label != option.label) {
            OptionText(label, true)
        } else {
            OptionText(option.label, false)
        }
    }

    /** The lines a proposed diff adds and removes. */
    fun counts(parts: List<ConversationPart>): Pair<Int, Int>? {
        val diff = parts.firstOrNull { it.style == ConversationPart.Style.Diff } ?: return null
        val lines = diff.text.split('\n')
        return lines.count { it.startsWith("+") } to lines.count { it.startsWith("-") }
    }
}
