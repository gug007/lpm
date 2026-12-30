package cx.lpm.mobile.core.demo

/**
 * Demo Mode's `restartTerminal` with `running`: the agent starts again in its tab with the
 * same chat, once its turn is over (iOS `DemoRestartAgent`).
 */
internal fun DemoServer.demoRestartAgent(term: DemoWorld.Terminal) {
    if (term.cli.isEmpty()) return
    updateTerminal(term.id) { it.restartsWhenDone = true }
    demoRestartFinished(term.project)
}

internal fun DemoServer.demoRestartFinished(project: String) {
    for (t in world.terminals[project].orEmpty().toList()) {
        if (!t.restartsWhenDone || demoBusy(project, t.id)) continue
        updateTerminal(t.id) { it.restartsWhenDone = false }
        emit(t.id, "\r\n\r\n" + claudeWelcome(project))
    }
}
