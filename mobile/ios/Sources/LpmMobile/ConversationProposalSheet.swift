import SwiftUI

/// A proposed plan whole, full screen, to read at length. The desktop's
/// ConversationProposalDocument.
struct ConversationProposalSheet: View {
    let plan: String
    let state: ConversationProposal.State
    let source: AnswerSource
    /// An answer picked under it closes it, the message box then to write in when `writing`.
    let onAnswered: (_ writing: Bool) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var copied = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text(state.label)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                    MarkdownText(plan)
                }
                .frame(maxWidth: 680, alignment: .leading)
                .frame(maxWidth: .infinity)
                .padding(16)
                .textSelection(.enabled)
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if state == .waiting { ConversationProposalAnswers(source: source, onClose: onAnswered) }
            }
            .navigationTitle("Proposed Plan")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button(copied ? "Copied" : "Copy") {
                        UIPasteboard.general.string = plan
                        copied = true
                    }
                }
                ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
            }
        }
    }
}
