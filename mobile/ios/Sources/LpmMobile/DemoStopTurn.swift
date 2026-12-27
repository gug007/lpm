import Foundation

private let reset = "\u{1B}[0m"
private let bold = "\u{1B}[1m"
private let dim = "\u{1B}[2m"

/// Demo Mode's Claude stopped as Esc stops it, for a rewind asked to stop the turn
/// first (`rewindAgent` with `stop`).
extension DemoServer {
    /// Claude is at work, or waits on a question: the Mac rewinds only once it's stopped.
    func demoBusy(_ id: String) -> Bool {
        guard let term = demoTerminal(id) else { return false }
        return term.responding || (term.scriptStarted && !term.scriptFinished)
            || demoQuestion(terminal: id, project: term.project) != nil
    }

    /// The sample run or a reply ends where it got to, and a question goes unanswered.
    func demoStopTurn(_ id: String) {
        guard let term = demoTerminal(id) else { return }
        updateTerminal(id) { t in
            t.stops += 1
            t.scriptStarted = true
            t.scriptFinished = true
            t.responding = false
            t.queuedInput = ""
            t.queuedSubmit = false
        }
        world.askForms[id] = nil
        world.approvals[id] = nil
        world.answeredDialogs.insert(id)
        emit(id, "\r\n  \(dim)⎿  Interrupted by user\(reset)\r\n\r\n\(bold)>\(reset) ")
        demoSetAgentStatus(project: term.project, entries: [statusEntry(id, "Waiting", 30)])
        pauseQueued(id)
    }
}
