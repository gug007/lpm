import Foundation

/// What kept a prompt out of the agent's terminal: a panel open in there in place of the
/// input box, which Esc closes or only steps back in, the shell of an agent that quit, or a
/// question, which would take it as its answer.
enum PromptHold {
    case closes, stays, quit, asks

    init(page: String) {
        self = switch page {
        case "close": .closes
        case "quit": .quit
        case "ask": .asks
        default: .stays
        }
    }
}

extension ConversationList {
    /// A prompt sent from here was held: a panel would have taken it as keys, and a shell
    /// would have run it.
    mutating func hold(_ text: String, by hold: PromptHold) {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let at = sending.firstIndex(where: { $0.onItsWay && $0.text == text }) else { return }
        sending[at].failed = true
        sending[at].heldBy = hold
    }
}

extension AppModel {
    /// Whether the agent in `terminal` waits on a question, one not read yet included, that a
    /// prompt typed there now would answer.
    func holdsPrompts(terminal: String, project: String) -> Bool {
        guard askReply(terminal: terminal, project: project) == .prompt else { return true }
        guard let row = agentRow(terminal: terminal, project: project), row.state == .needsYou else { return false }
        return agentDialogs.read(terminal: terminal, key: row.id)?.dialog?.aside != true
    }

    /// The terminal's page took a prompt, or held it by `hold`. One that a question came up
    /// under goes back to the tab's message box.
    func promptWent(_ text: String, in terminal: String, project: String, heldBy hold: PromptHold?) {
        switch hold {
        case nil: reviewComments.went(text, in: terminal)
        case .asks:
            conversations.dropSending(terminal, text.trimmingCharacters(in: .whitespacesAndNewlines))
            composer(of: terminal, project: project).keepForLater(text)
        case let hold?: conversations.noteHeld(terminal, text, hold)
        }
    }

    /// Sends what another screen wrote for the agent in `terminal`, such as the comments of a
    /// review, once the terminal's own screen is up.
    func sendWritten(_ prompt: String, to terminal: String, project: String) {
        guard holdsPrompts(terminal: terminal, project: project) || !submit(terminal, prompt) else { return }
        let composer = composer(of: terminal, project: project)
        if holdsPrompts(terminal: terminal, project: project) {
            composer.keepForLater(prompt)
        } else {
            composer.takeBack(prompt)
        }
    }
}

extension ComposerStore {
    /// Puts a prompt the agent's question kept from going back in the message box, as it was
    /// written, and says why.
    func keepForLater(_ words: String, todo: String? = nil, draft: String? = nil) {
        takeBack(ConversationAgentsTray.typed(words), todo: todo, draft: draft)
        notice = ComposerToast(text: AskReply.waitTitle, detail: AskReply.backDetail)
    }
}
