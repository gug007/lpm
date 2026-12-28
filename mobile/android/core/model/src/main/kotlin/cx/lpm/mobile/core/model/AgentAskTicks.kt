package cx.lpm.mobile.core.model

/**
 * The boxes ticked in a pick-many question and still on their way to the Mac, with the
 * person's own choice written among them, then its Submit (iOS `AgentAskTicks`). They go one
 * at a time, each once the Mac's screen shows the one before, and the card shows them ticked
 * meanwhile.
 */
data class AgentAskTicks(private val question: String, private val steps: List<Step>) {
    /**
     * [on]: what the box turns to; null for Submit, which nothing follows. [text]: the words
     * that go in an own choice's box.
     */
    data class Step(val key: String, val on: Boolean?, val text: String? = null) {
        internal fun stands(option: AgentDialogOption): Boolean =
            option.checked == on && (text == null || option.holds(text))
    }

    /** More can follow: Submit isn't on its way yet. */
    val open: Boolean get() = steps.last().on != null

    /** Submit is waiting on the ticks before it. */
    val submits: Boolean get() = !open

    /** The words the first one writes; null for a tick or Submit. */
    val text: String? get() = steps.first().text

    /** Whether the words the first one writes are in their box on [dialog], whose id may stay. */
    fun wrote(dialog: AgentDialog?): Boolean = text != null && dialog?.question == question &&
        dialog.options.any { it.key == steps.first().key && steps.first().stands(it) }

    /** With [text] in [own]'s box after the ones on their way; null for one that can't follow. */
    fun adding(text: String, own: AgentDialogOption): AgentAskTicks? = if (open && own.input &&
        own.checked != null
    ) {
        copy(steps = steps + step(text, own))
    } else {
        null
    }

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
            if (steps[i].on == null || !steps[i].stands(option)) {
                return copy(steps = steps.drop(i)) to option
            }
        }
        return null
    }

    companion object {
        private fun step(text: String, own: AgentDialogOption) =
            Step(own.key, text.isNotBlank(), text)

        /** [text] on its way into [own]'s box; null when it isn't a pick-many question's. */
        fun writing(text: String, own: AgentDialogOption, dialog: AgentDialog): AgentAskTicks? =
            if (own.input && own.checked != null) {
                AgentAskTicks(dialog.question, listOf(step(text, own)))
            } else {
                null
            }

        /** Null when [option] isn't a box, whose answer nothing can follow. */
        fun of(option: AgentDialogOption, dialog: AgentDialog): AgentAskTicks? =
            if (option.toggles) {
                AgentAskTicks(dialog.question, listOf(Step(option.key, option.checked != true)))
            } else {
                null
            }
    }
}
