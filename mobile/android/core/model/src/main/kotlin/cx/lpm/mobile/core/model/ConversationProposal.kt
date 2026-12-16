package cx.lpm.mobile.core.model

/**
 * A plan the agent put up for approval: where it stands, whether it's long enough to show
 * its start first, and what it comes to in a line. iOS `ConversationProposal`, the
 * desktop's src/conversation/proposal.ts.
 */
object ConversationProposal {
    enum class State { Waiting, Approved, Declined }

    /** Plans longer than this many lines show their start, and open whole on asking. */
    const val HELD_LINES = 6

    /**
     * Waiting on the reader while the agent's turn is still on, approved once the agent
     * went ahead with it, and otherwise turned down or left behind.
     */
    fun state(tool: ConversationTool, live: Boolean): State = when {
        tool.state == ConversationTool.State.Done -> State.Approved
        tool.state == ConversationTool.State.Running && live -> State.Waiting
        else -> State.Declined
    }

    fun held(plan: String): Boolean = plan.split("\n").size > HELD_LINES

    /** What a plan is called, and how many steps it lists; 0 when they aren't one list. */
    data class Gist(val title: String, val steps: Int)

    private val fence = Regex("^\\s*(```|~~~)")
    private val step = Regex("^(\\d+)[.)]\\s+\\S")
    private val marker = Regex("^\\s{0,3}(#{1,6}\\s+|>\\s?|[-*+]\\s+|\\d+\\.\\s+)")
    private const val PLAN = "^((proposed|implementation) )?plan"
    private val onlyPlan = Regex("$PLAN:?$", RegexOption.IGNORE_CASE)
    private val planLead = Regex("$PLAN\\s*[:–—-]\\s*", RegexOption.IGNORE_CASE)

    /** A plan in a line, once it's been answered. [plain] takes the Markdown off a line. */
    fun gist(plan: String, plain: (String) -> String): Gist {
        var title = ""
        var steps = 0
        var counted = true
        var fenced = false
        for (line in plan.lines()) {
            if (fence.containsMatchIn(line)) {
                fenced = !fenced
                continue
            }
            if (fenced) continue
            if (title.isEmpty()) title = name(plain(line.replace(marker, "")).trim())
            val number = step.find(line)?.groupValues?.get(1) ?: continue
            steps += 1
            if (number.toIntOrNull() != steps) counted = false
        }
        return Gist(title, if (counted && steps > 1) steps else 0)
    }

    /** The words that can name a plan: not those that only say it is one. */
    private fun name(words: String): String =
        if (words.none(Char::isLetterOrDigit) || onlyPlan.matches(words)) {
            ""
        } else {
            words.replace(planLead, "")
        }
}
