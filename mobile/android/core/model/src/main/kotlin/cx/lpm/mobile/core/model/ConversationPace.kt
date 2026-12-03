package cx.lpm.mobile.core.model

/**
 * How live the list is drawn, in step with what it holds (iOS `ConversationPace`). The
 * agent's status and its entries reach the phone apart: the status turns working a
 * moment before the new prompt is in, and done a moment before the last answer is.
 * Drawn by the status alone, a finished turn would open and fold again, and a turn would
 * fold on what it held before its answer and shift once more when it came.
 */
class ConversationPace {
    /**
     * The agent's status as of the entries: taken with the first entries that come in
     * after it changed, or once it's held for [WAIT_MS] with none.
     */
    var live = false
        private set
    private var items: List<ConversationItem>? = null

    /** The last entry while the agent wasn't live. */
    private var endedOn: String? = null

    /**
     * The turns go on: live, and something came in since it last wasn't. Until then the
     * turn the agent finished stays finished.
     */
    val working: Boolean get() = live && items?.lastOrNull()?.id != endedOn

    /**
     * The entries as they are, the [status] now, and the status once it's held for
     * [WAIT_MS] ([settled]; null while it's changing).
     */
    fun read(items: List<ConversationItem>, status: Boolean, settled: Boolean?) {
        if (this.items != items) {
            this.items = items
            live = status
        } else if (settled == status) {
            live = status
        }
        if (!live) items.lastOrNull()?.id?.let { endedOn = it }
    }

    companion object {
        /**
         * How long a changed status waits for entries before it's taken without them: a
         * tick of the Mac's watch, which sends only what changed, and the way here.
         */
        const val WAIT_MS = 700L
    }
}
