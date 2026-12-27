import SwiftUI

/// On a changed file's row: takes back what the turn did to that file alone, after
/// asking. Held while the agent works. The desktop's ConversationUndoFile.
struct ConversationUndoFileButton: View {
    @Environment(AppModel.self) private var model
    let undo: TurnUndo
    let source: AnswerSource
    let file: UndoTarget.File
    /// The tab's agent is at work.
    let held: Bool

    var body: some View {
        let checking = model.undoTurns.checking.contains(source.terminal)
        Button(action: tap) {
            Image(systemName: "arrow.uturn.backward")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .frame(width: 32, height: 40)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .opacity(held || checking ? 0.5 : 1)
        .accessibilityLabel("Undo \(file.name)")
        .accessibilityHint(held ? UndoTurnText.waitForAgent : "")
    }

    private func tap() {
        if held { return model.holdUndoTurn(terminal: source.terminal) }
        Haptics.tap()
        model.startUndoTurn(UndoTarget(project: source.project, terminal: source.terminal,
                                       checkpoint: undo.checkpoint, prompt: undo.prompt, file: file))
    }
}
