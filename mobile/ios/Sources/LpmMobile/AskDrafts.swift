import Foundation

/// Answers being written in a question card's own field, by terminal, question and choice:
/// another question of the form can be looked at meanwhile, and a card scrolled away comes
/// back with them. The desktop's askDrafts.ts.
@Observable @MainActor
final class AskDrafts {
    private struct Box: Hashable {
        let question: String
        let key: String
    }

    private var drafts: [String: [Box: String]] = [:]

    func text(_ option: AgentDialogOption, of dialog: AgentDialog, in terminal: String) -> String? {
        drafts[terminal]?[Box(question: dialog.question, key: option.key)]
    }

    /// An emptied field is written over too: it takes back the choice added before. Nil for
    /// one that's sent or closed.
    func keep(_ text: String?, for option: AgentDialogOption, of dialog: AgentDialog, in terminal: String) {
        let box = Box(question: dialog.question, key: option.key)
        guard drafts[terminal]?[box] != text else { return }
        drafts[terminal, default: [:]][box] = text
    }

    /// The text box of `dialog` an answer is being written for, if any.
    func drafted(in dialog: AgentDialog, of terminal: String) -> AgentDialogOption? {
        guard let drafts = drafts[terminal] else { return nil }
        return dialog.options.first { $0.input && drafts[Box(question: dialog.question, key: $0.key)] != nil }
    }

    func clear(_ terminal: String) {
        if drafts[terminal] != nil { drafts[terminal] = nil }
    }
}
