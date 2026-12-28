import SwiftUI

/// Keeps what a terminal's agent asks read while the tab shows its terminal, as its chat
/// does: the message box answers the question, or keeps the message until it's answered.
struct TerminalAskWatch: ViewModifier {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo
    /// The chat shows instead, and reads it itself.
    let chat: Bool

    func body(content: Content) -> some View {
        let row = chat ? nil : model.agentRow(terminal: term.id, project: term.project)
        let waiting = row.flatMap { $0.state == .needsYou ? $0 : nil }
        content.task(id: waiting.map { "\(term.id)|\($0.id)|\($0.since ?? 0)" }) {
            guard let waiting else { return }
            await model.agentDialogs.follow(project: term.project, terminal: term.id, key: waiting.id)
        }
    }
}
