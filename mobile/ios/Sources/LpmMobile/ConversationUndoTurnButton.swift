import SwiftUI

/// Under a finished turn whose files lpm saved before it started: takes back what the
/// turn changed, after saying what goes. Held while the agent works, since it may be
/// changing the same files. `inline` sits among the reply's buttons, as an icon. The
/// desktop's ConversationUndoTurn.
struct ConversationUndoTurnButton: View {
    @Environment(AppModel.self) private var model
    let undo: TurnUndo
    let source: AnswerSource
    /// The tab's agent is at work.
    let held: Bool
    var inline = false

    var body: some View {
        if model.canUndoTurn {
            let checking = model.undoTurns.checking.contains(source.terminal)
            Button(action: tap) {
                if inline {
                    Image(systemName: "arrow.uturn.backward")
                        .font(.system(size: 15))
                        .foregroundStyle(.secondary)
                        .frame(width: 34, height: 30)
                        .contentShape(Rectangle())
                } else {
                    Label(UndoTurnText.label, systemImage: "arrow.uturn.backward")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .padding(.vertical, 2)
                        .contentShape(Rectangle())
                }
            }
            .buttonStyle(.plain)
            .opacity(held || checking ? 0.5 : 1)
            .accessibilityLabel(UndoTurnText.label)
            .accessibilityHint(held ? UndoTurnText.waitForAgent : "")
        }
    }

    private func tap() {
        if held { return model.holdUndoTurn(terminal: source.terminal) }
        Haptics.tap()
        model.startUndoTurn(UndoTarget(project: source.project, terminal: source.terminal,
                                       checkpoint: undo.checkpoint, prompt: undo.prompt))
    }
}
