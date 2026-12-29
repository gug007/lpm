package cx.lpm.mobile.feature.automations.conversation

/** What an ended run's page asked for, until the Mac has done it. */
internal data class AutomationRunAsked(
    /** Run again was pressed, and its run opens once the Mac has started it. */
    val again: Boolean = false,
    /** It has started: the page of the run going now is next. */
    val started: Boolean = false,
    /** Continue in terminal was pressed, then its tab opened. */
    val continuing: Boolean = false,
    val continued: Boolean = false
) {
    /** [pending]: the Mac hasn't answered yet; [reached]: its answer could have come. */
    fun seeing(running: Boolean, pending: Boolean, failed: Boolean, reached: Boolean) = copy(
        again = again && !running && !failed,
        started = started || (again && running && !failed),
        continuing = continuing && pending,
        continued = continued || (continuing && !pending && !failed && reached)
    )
}
