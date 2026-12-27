package cx.lpm.mobile.core.demo

// Demo Mode's Claude stopped as Esc stops it, for a rewind asked to stop the turn first
// (`rewindAgent` with `stop`).

/** Claude is at work, or waits on a question: the Mac rewinds only once it's stopped. */
internal fun DemoServer.demoBusy(id: String): Boolean {
    val term = demoTerminal(id) ?: return false
    return term.responding || (term.scriptStarted && !term.scriptFinished) ||
        demoQuestion(id, term.project) != null
}

/** The sample run or a reply ends where it got to, and a question goes unanswered. */
internal fun DemoServer.demoStopTurn(id: String) {
    val term = demoTerminal(id) ?: return
    val project = term.project
    updateTerminal(id) {
        it.stops += 1
        it.scriptStarted = true
        it.scriptFinished = true
        it.responding = false
        it.queuedInput = ""
        it.queuedSubmit = false
    }
    world.askForms = world.askForms - id
    world.approvals -= id
    world.answeredDialogs = world.answeredDialogs + id
    emit(id, "\r\n  $DIM⎿  Interrupted by user$RESET\r\n\r\n$BOLD>$RESET ")
    demoSetAgentStatus(project = project, entries = listOf(statusEntry(id, "Waiting", 30)))
    pauseQueued(id)
}
