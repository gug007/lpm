import SwiftUI

/// Copies a proposed plan, or opens the whole of it full screen.
struct ConversationProposalActions: View {
    let plan: String
    let state: ConversationProposal.State
    let source: AnswerSource
    @Environment(AppModel.self) private var model
    @State private var document = false
    /// The answer picked in the document goes on in the message box.
    @State private var writing = false

    var body: some View {
        HStack(spacing: 6) {
            Button { UIPasteboard.general.string = plan } label: { Image(systemName: "doc.on.doc") }
                .accessibilityLabel("Copy Plan")
            Button { document = true } label: { Image(systemName: "arrow.up.left.and.arrow.down.right") }
                .accessibilityLabel("Open Plan")
        }
        .buttonStyle(.borderless)
        .tint(.secondary)
        .sheet(isPresented: $document, onDismiss: focus) {
            ConversationProposalSheet(plan: plan, state: state, source: source) {
                writing = $0
                document = false
            }
            // It's over the chat, so what opens in it moves nothing there.
            .environment(\.readerToggles, ReaderToggles())
        }
    }

    private func focus() {
        guard writing else { return }
        writing = false
        model.focusComposer(source)
    }
}
