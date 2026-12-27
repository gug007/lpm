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
     * The calls a question may be about: the live turn's still running, oldest first, but
     * a sub-agent's, whose questions are about calls of its own.
     */
    fun askedSteps(items: List<ConversationItem>): List<ConversationItem> =
        items.takeLastWhile { !it.startsTurn }.filter {
            it.tool?.state == ConversationTool.State.Running && it.tool?.agent == null
        }

    /**
     * The live turn's entries without the question the agent waits on, which its card and
     * the working line before it say: the step comes back with the answer.
     */
    fun withoutQuestion(items: List<ConversationItem>): List<ConversationItem> {
        val asking = askedSteps(items).filter { it.tool?.verb == QUESTION_VERB }.map { it.id }
        return if (asking.isEmpty()) items else items.filter { it.id !in asking }
    }

    /**
     * The step the question card shows whole: the call [dialog] names, the closest of
     * several at once. A tool it doesn't name is the only one running, but a command or a
     * file would be named: what's approved is never guessed. Not the agent's own question,
     * which the card already reads off the screen, nor for a notice, which asks about none,
     * nor a helper's, which asks about its own calls.
     */
    fun stepAsked(steps: List<ConversationItem>, dialog: AgentDialog): ConversationItem? {
        if (dialog.notice || dialog.details.any(fromHelper::containsMatchIn)) return null
        val aboutFile = asksAboutFile.containsMatchIn(dialog.question)
        val shown = listOf(dialog.question) + dialog.details + dialog.more
        val said = squeeze(if (aboutFile) dialog.question else shown.joinToString(""))
        val asking = steps.filter { it.tool?.verb != QUESTION_VERB }
        val named = asking.maxByOrNull { namedIn(said, it) }?.takeIf { namedIn(said, it) > 0 }
        val only = asking.firstOrNull()?.takeIf {
            steps.size == 1 && it.tool?.what != "run" && !aboutFile && dialog.folded == 0
        }
        return named ?: only
    }

    /** Claude Code's title over what a helper agent asks for: "Fetch · from the web-fetch agent". */
    private val fromHelper = Regex(" · from the .+ agent\\b")
    private val asksAboutFile =
        Regex("^Do you want to (make this edit to|create|overwrite) ", RegexOption.IGNORE_CASE)

    /** How much of what [step] is called is in [said]: 0 when none of it is. */
    private fun namedIn(said: String, step: ConversationItem): Int {
        val tool = step.tool ?: return 0
        val names = listOf(tool.command, tool.subject, tool.path.substringAfterLast('/'))
        return names.maxOf { name ->
            val key = squeeze(name)
            when {
                key.length <= 2 -> 0
                key in said -> key.length
                key.length <= NAMED_CHARS -> 0
                key.take(NAMED_CHARS) in said || key.takeLast(NAMED_CHARS) in said -> NAMED_CHARS
                else -> 0
            }
        }
    }

    /** How much of a long command the screen is sure to show, from its start or its end. */
    private const val NAMED_CHARS = 60

    private fun squeeze(text: String): String = text.filterNot(Char::isWhitespace)

    /** "Claude wants to edit deploy.yml", or null when the step doesn't say what it wants approved. */
    fun title(agent: String, tool: ConversationTool?): String? {
        if (tool == null) return null
        if (tool.what == "run") return "$agent wants to run a command"
        val want = wants[tool.verb] ?: return null
        return if (tool.subject.isEmpty()) null else "$agent wants to $want ${tool.subject}"
    }

    /** What the agent says the command it asks about is for, under the [title]. */
    fun purpose(tool: ConversationTool?, dialog: AgentDialog): String? =
        if (tool?.what == "run") dialog.commandPurpose else null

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

    /** The lines a proposed diff adds and removes; null while some of it isn't here. */
    fun counts(parts: List<ConversationPart>): Pair<Int, Int>? {
        val diff = parts.firstOrNull { it.style == ConversationPart.Style.Diff } ?: return null
        if (diff.later > 0) return null
        val lines = diff.text.split('\n')
        return lines.count { it.startsWith("+") } to lines.count { it.startsWith("-") }
    }
}
