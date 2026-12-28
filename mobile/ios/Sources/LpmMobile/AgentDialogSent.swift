import Foundation

/// A question as an answer names it: asked again word for word, it's another one, of a
/// later report.
struct AskedDialog: Equatable {
    let id: String
    let ts: Int

    init?(_ read: AgentDialogRead) {
        guard let id = read.dialog?.id else { return nil }
        self.id = id
        ts = read.ts
    }
}

/// An answer or a form action on its way to the Mac.
struct AgentDialogSent {
    enum After {
        /// The dialog goes: the agent moves on.
        case ends
        /// A pick that leaves the dialog changed: a box ticked, a form's next question.
        case changes
        /// A form action, or an answer written in a box that doesn't end the
        /// dialog, which may leave its id as it was.
        case redraws
    }

    let terminal: String
    /// The question it was made on.
    let asked: AskedDialog
    let after: After
    /// Once the Mac took it.
    var done: (() -> Void)? = nil
    /// Once the Mac refused it (`refused`) or couldn't be reached, with why.
    var failed: ((_ error: String, _ refused: Bool) -> Void)? = nil
}

/// An answer to a question of a form that shows another one: its own comes back on screen
/// first, and `go` answers it there.
struct AskReturn {
    let target: AskAnswerTarget
    let go: (AgentDialogRead) -> Void
    let failed: (String) -> Void
}
