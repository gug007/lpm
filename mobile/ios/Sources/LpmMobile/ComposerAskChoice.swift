import SwiftUI

/// Over the message box when a message was sent while the agent waits for a yes or a no:
/// it goes with either, as the question card's note buttons do. The desktop's
/// ComposerAskChoice.
struct ComposerAskChoice: View {
    let choice: AskChoice
    let canSend: Bool
    let onPick: (AgentDialogOption) -> Void
    let onCancel: () -> Void

    var body: some View {
        ComposerAskLine(what: choice.what, about: AskChoice.about, close: AskChoice.close, lines: 2, onClose: onCancel) {
            FlowLayout(spacing: 8) {
                ForEach(choice.boxes) { box in
                    ComposerAskButton(title: AskChoice.label(box), canSend: canSend) { onPick(box) }
                }
            }
            .padding(.leading, 22)
            .padding(.bottom, 4)
        }
    }
}
