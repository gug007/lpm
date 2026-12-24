import Foundation

/// What kept a prompt out of the agent's terminal: a panel open in there in place of the
/// input box, which Esc closes or only steps back in, or the shell of an agent that quit.
enum PromptHold {
    case closes, stays, quit

    init(page: String) {
        self = switch page {
        case "close": .closes
        case "quit": .quit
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
