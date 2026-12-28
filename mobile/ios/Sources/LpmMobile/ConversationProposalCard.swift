import SwiftUI

/// A plan waiting for approval, as the document it is: its start, the rest on asking,
/// and the whole of it full screen. The desktop's ConversationProposalCard.
struct ConversationProposalCard: View {
    let plan: String
    let source: AnswerSource
    @Environment(\.readerToggles) private var readerToggles
    @State private var shown = false

    private var held: Bool { ConversationProposal.held(plan) }

    var body: some View {
        let clipped = held && !shown
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                Image(systemName: "doc.text")
                    .foregroundStyle(.secondary)
                    .accessibilityHidden(true)
                Text("Proposed plan").fontWeight(.semibold)
                Text(ConversationProposal.State.waiting.label)
                    .foregroundStyle(.orange)
                    .lineLimit(1)
                Spacer(minLength: 8)
                ConversationProposalActions(plan: plan, state: .waiting, source: source)
            }
            .font(.footnote)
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
                Button(shown ? "Show Less" : "Show All") {
                    readerToggles.flip($shown)
                }
                .font(.footnote.weight(.semibold))
                .buttonStyle(.borderless)
            }
        }
        .padding(.vertical, 10)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}
