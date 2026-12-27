import SwiftUI

/// Over the message box while it writes the answer to the agent's question
/// (AskAnswer.swift): which question, a plan's other way to send it (with a yes),
/// and a way out that keeps what's written. The desktop's ComposerAskBanner.
struct ComposerAskBanner: View {
    let target: AskAnswerTarget
    let canSend: Bool
    let onApprove: () -> Void
    let onCancel: () -> Void

    var body: some View {
        ComposerAskLine(what: target.label, about: target.about, close: "Don't answer here", onClose: onCancel) {
            if target.plan {
                ComposerAskButton(title: "Approve with this feedback", canSend: canSend, action: onApprove)
                    .padding(.leading, 22)
                    .padding(.bottom, 4)
            }
        }
    }
}
