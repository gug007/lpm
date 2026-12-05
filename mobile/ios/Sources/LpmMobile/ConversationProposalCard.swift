import SwiftUI

/// A plan the agent put up for approval, as the document it is: where it stands, its
/// start, the rest on asking, and the whole of it full screen. The desktop's
/// ConversationProposal.
struct ConversationProposalCard: View {
    let plan: String
    let state: ConversationProposal.State
    @State private var shown = false
    @State private var document = false

    private var held: Bool { ConversationProposal.held(plan) }
    private var tone: Color {
        switch state {
        case .waiting: return .orange
        case .approved: return .green
        case .declined: return .secondary
        }
    }

    var body: some View {
        let clipped = held && !shown
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                Image(systemName: "doc.text")
                    .foregroundStyle(.secondary)
                    .accessibilityHidden(true)
                Text("Proposed plan").fontWeight(.semibold)
                Text(state.label)
                    .foregroundStyle(tone)
                    .lineLimit(1)
                Spacer(minLength: 8)
                Button { UIPasteboard.general.string = plan } label: { Image(systemName: "doc.on.doc") }
                    .accessibilityLabel("Copy Plan")
                Button { document = true } label: { Image(systemName: "arrow.up.left.and.arrow.down.right") }
                    .accessibilityLabel("Open Plan")
            }
            .font(.footnote)
            .buttonStyle(.borderless)
            .tint(.secondary)
            MarkdownText(plan)
                .frame(maxWidth: .infinity, maxHeight: clipped ? 150 : nil, alignment: .topLeading)
                .clipped()
                .mask {
                    if clipped {
                        LinearGradient(stops: [.init(color: .black, location: 0.65), .init(color: .clear, location: 1)],
                                       startPoint: .top, endPoint: .bottom)
                    } else {
                        Rectangle()
                    }
                }
            if held {
                Button(shown ? "Show Less" : "Show All") { shown.toggle() }
                    .font(.footnote.weight(.semibold))
                    .buttonStyle(.borderless)
            }
        }
        .padding(.vertical, 10)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .sheet(isPresented: $document) { ConversationProposalSheet(plan: plan, state: state) }
    }
}
