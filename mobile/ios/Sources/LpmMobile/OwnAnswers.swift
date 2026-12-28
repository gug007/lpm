import Foundation

/// The answers in the user's own words given to the questions a terminal's agent asks now,
/// in the order they were given: cancelling them puts the words back in the message box.
/// The desktop's conversation/ownAnswer.ts.
@MainActor
final class OwnAnswers {
    private struct Given {
        let dialog: AgentDialog
        let text: String
    }

    private var given: [String: [Given]] = [:]

    /// `text` went into `dialog`, which still waits: a form, or a question with more to pick.
    func note(_ text: String, to dialog: AgentDialog, in terminal: String) {
        // Those of a form before it were sent with it.
        let others = (given[terminal] ?? []).filter {
            $0.dialog.question != dialog.question && $0.dialog.sameForm(as: dialog)
        }
        let words = text.trimmingCharacters(in: .whitespacesAndNewlines)
        given[terminal] = words.isEmpty ? others : others + [Given(dialog: dialog, text: words)]
    }

    /// The words given to `dialog` and the rest of its form, for when it's cancelled; nil without any.
    func words(_ terminal: String, from dialog: AgentDialog) -> String? {
        let back = (given[terminal] ?? []).filter {
            $0.dialog.question == dialog.question || $0.dialog.sameForm(as: dialog)
        }
        return back.isEmpty ? nil : back.map(\.text).joined(separator: "\n\n")
    }

    /// The questions were answered or cancelled.
    func forget(_ terminal: String) { given[terminal] = nil }
}
