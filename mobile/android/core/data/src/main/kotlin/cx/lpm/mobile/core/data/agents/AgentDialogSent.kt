package cx.lpm.mobile.core.data.agents

/**
 * A pick, written answer or form action: its terminal, the dialog it was made in, what
 * it leaves, whether it was written, and who waits on the Mac's word.
 */
internal data class AgentDialogSent(
    val terminal: String,
    val asked: AskedDialog,
    val after: After,
    val written: Boolean = false,
    val done: ((WriteOutcome) -> Unit)? = null
) {
    enum class After {
        /** The dialog goes: the agent moves on. */
        Ends,

        /** A pick that leaves the dialog changed: a box ticked, a form's next question. */
        Changes,

        /**
         * A form action, or an answer written in a box that doesn't end the dialog, which
         * may leave its id as it was.
         */
        Redraws
    }
}
