import SwiftUI

/// Under a finished turn whose files lpm saved before it started: takes back what the
/// turn changed, after saying what goes. Held while the agent works, since it may be
/// changing the same files. `inline` is words in the reply's line, just "Undo" where it
/// comes right `afterFiles`. The desktop's ConversationUndoTurn.
struct ConversationUndoTurnButton: View {
    @Environment(AppModel.self) private var model
    let undo: TurnUndo
    let source: AnswerSource
    /// The tab's agent is at work.
    let held: Bool
    var inline = false
    var afterFiles = false

    var body: some View {
        if model.canUndoTurn {
            let checking = model.undoTurns.checking.contains(source.terminal)
            Button(action: tap) {
                if inline {
                    Text(afterFiles ? "Undo" : UndoTurnText.label)
                        .foregroundStyle(.secondary)
                        .fixedSize()
                        .padding(.horizontal, 6)
                        .frame(minHeight: 30)
                        .contentShape(Rectangle())
                        .padding(.trailing, -6)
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
                                       checkpoint: undo.checkpoint, prompt: undo.prompt, paths: undo.paths))
    }
}
