package cx.lpm.mobile.core.model

/**
 * A line of a run of steps in the compact chat: a step, and the [thought] that came with
 * it, shown at the line's end rather than on a line of its own.
 */
data class ConversationStepLine(
    val step: ConversationStep,
    val thought: ConversationStep.Call? = null
) {
    companion object {
        /**
         * The lines for [steps] (the desktop's stepLines): a thought joins the step it led
         * to, or the one before it when it's last in the run; one with no step to join, or
         * one after another, keeps its line, and so does one with words, for its first
         * sentence ([gist]) to show beside its time.
         */
        fun of(
            steps: List<ConversationStep>,
            gist: (ConversationTool) -> String?
        ): List<ConversationStepLine> {
            val lines = mutableListOf<ConversationStepLine>()
            var at = 0
            while (at < steps.size) {
                val step = steps[at]
                if (step is ConversationStep.Call && step.isThought && gist(step.tool) == null) {
                    val next = steps.getOrNull(at + 1)
                    if (next != null && !next.isThought) {
                        lines += ConversationStepLine(next, step)
                        at += 2
                        continue
                    }
                    val before = lines.lastOrNull()
                    if (next == null && before != null && before.thought == null &&
                        !before.step.isThought
                    ) {
                        lines[lines.lastIndex] = before.copy(thought = step)
                        at++
                        continue
                    }
                }
                lines += ConversationStepLine(step)
                at++
            }
            return lines
        }

        /** How long a thought took, from its "Thought for 24s"; null when too short to say. */
        fun thoughtTime(verb: String): String? = THOUGHT_FOR.matchEntire(verb)?.groupValues?.get(1)

        /**
         * Steps right under the words that said they'd take them, which the compact chat
         * keeps close; [above] is the row over [row].
         */
        fun hugsWords(above: ConversationRow?, row: ConversationRow): Boolean =
            row is ConversationRow.Steps && above.isWords

        private val THOUGHT_FOR = Regex("Thought for (.+)")
    }
}

internal val ConversationStep.isThought: Boolean
    get() = this is ConversationStep.Call && tool.isThought

/** What the agent wrote, rather than did. */
internal val ConversationRow?.isWords: Boolean
    get() = this is ConversationRow.Reply ||
        (this is ConversationRow.Entry && item.kind is ConversationItem.Kind.Text)
