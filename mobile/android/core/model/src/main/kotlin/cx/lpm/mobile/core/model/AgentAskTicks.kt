package cx.lpm.mobile.core.model

/**
 * The boxes ticked in a pick-many question and still on their way to the Mac, then its
 * Submit (iOS `AgentAskTicks`). They go one at a time, each once the Mac's screen shows
 * the one before, and the card shows them ticked meanwhile.
 */
data class AgentAskTicks(private val question: String, private val steps: List<Step>) {
    /** [on]: what the box turns to; null for Submit, which nothing follows. */
    data class Step(val key: String, val on: Boolean?)

    /** More can follow: Submit isn't on its way yet. */
    val open: Boolean get() = steps.last().on != null

    /** Submit is waiting on the ticks before it. */
    val submits: Boolean get() = !open

    /** With [option] after the ones on their way; null for one that can't follow them. */
    operator fun plus(option: AgentDialogOption): AgentAskTicks? = when {
        !open -> null
        option.toggles -> copy(steps = steps + Step(option.key, shown(option) != true))
        option.key == AgentDialogOption.SUBMIT_KEY -> copy(steps = steps + Step(option.key, null))
        else -> null
    }

    /** What [option]'s box shows: what it turns to once the ones on their way are there. */
    fun shown(option: AgentDialogOption): Boolean? =
        steps.lastOrNull { it.key == option.key }?.on ?: option.checked

    /**
     * The first is on the Mac's screen, now [dialog]: the rest, and the answer that goes
     * next. A box that already stands as wanted takes none; null once the row is over.
     */
    fun next(dialog: AgentDialog?): Pair<AgentAskTicks, AgentDialogOption>? {
        if (dialog == null || dialog.question != question) return null
        val options = dialog.options + listOfNotNull(dialog.submit)
        for (i in 1..steps.lastIndex) {
            val option = options.firstOrNull { it.key == steps[i].key } ?: return null
            if (steps[i].on == null || option.checked != steps[i].on) {
                return copy(steps = steps.drop(i)) to option
            }
        }
        return null
    }

    companion object {
        /** Null when [option] isn't a box, whose answer nothing can follow. */
        fun of(option: AgentDialogOption, dialog: AgentDialog): AgentAskTicks? =
            if (option.toggles) {
                AgentAskTicks(dialog.question, listOf(Step(option.key, option.checked != true)))
            } else {
                null
            }
    }
}
