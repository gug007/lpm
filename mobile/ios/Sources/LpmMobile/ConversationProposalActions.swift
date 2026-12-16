import SwiftUI

/// Copies a proposed plan, or opens the whole of it full screen.
struct ConversationProposalActions: View {
    let plan: String
    let state: ConversationProposal.State
    @State private var document = false

    var body: some View {
        HStack(spacing: 6) {
            Button { UIPasteboard.general.string = plan } label: { Image(systemName: "doc.on.doc") }
                .accessibilityLabel("Copy Plan")
            Button { document = true } label: { Image(systemName: "arrow.up.left.and.arrow.down.right") }
                .accessibilityLabel("Open Plan")
        }
        .buttonStyle(.borderless)
        .tint(.secondary)
        .sheet(isPresented: $document) { ConversationProposalSheet(plan: plan, state: state) }
    }
}
