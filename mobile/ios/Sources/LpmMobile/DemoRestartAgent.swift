import Foundation

/// Demo Mode's `restartTerminal` with `running`: the agent starts again in its tab with
/// the same chat, once its turn is over.
extension DemoServer {
    func demoRestartAgent(_ term: DemoWorld.Terminal) {
        guard !term.cli.isEmpty else { return }
        updateTerminal(term.id) { $0.restartsWhenDone = true }
        demoRestartFinished(term.project)
    }

    func demoRestartFinished(_ project: String) {
        for t in world.terminals[project] ?? [] where t.restartsWhenDone && !demoBusy(project, t.id) {
            updateTerminal(t.id) { $0.restartsWhenDone = false }
            emit(t.id, "\r\n\r\n" + claudeWelcome(project))
        }
    }
}
