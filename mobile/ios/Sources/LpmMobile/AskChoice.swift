import Foundation

/// A permission prompt that takes a note with its yes and its no, on screen as a message
/// was sent: the message goes with one of them. The desktop's useComposerAskChoice.ts.
struct AskChoice: Equatable {
    let read: AgentDialogRead
    /// The boxes of the answers that take a note.
    let boxes: [AgentDialogOption]
    /// The agent's short name.
    let agent: String

    static let about = "Your message goes with the answer"
    static let close = "Don't send it now"

    var what: String { "\(agent) waits for a yes or no" }

    static func label(_ box: AgentDialogOption) -> String { "Send with \(box.refuses ? "No" : "Yes")" }

    /// Whether `read` still shows the question.
    func asks(_ read: AgentDialogRead?) -> Bool {
        guard let read, read.terminalId == self.read.terminalId, let id = read.dialog?.id else { return false }
        return id == self.read.dialog?.id
    }
}

extension AppModel {
    /// Puts the cursor in the message box of `source`'s tab.
    func focusComposer(_ source: AnswerSource) {
        guard let term = terminals[source.project]?.first(where: { $0.id == source.terminal }) else { return }
        composerStore(for: term.id, project: term.project, label: term.label).focusAsked += 1
    }

    /// The yes and no a message sent now from `terminal`'s message box can go with, while
    /// the agent waits for one of them; nil when the question takes no note.
    func askChoice(terminal: String, project: String) -> AskChoice? {
        guard let (read, agent) = asked(terminal: terminal, project: project), let dialog = read.dialog else { return nil }
        let boxes = agentDialogs.amendBoxes(dialog, agent: agent)
        return boxes.isEmpty ? nil : AskChoice(read: read, boxes: boxes, agent: agent)
    }
}
