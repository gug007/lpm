import SwiftUI

/// A plan the reader has answered, on a line that opens to the whole of it. The
/// desktop's ConversationProposalFold.
struct ConversationProposalFold: View {
    let plan: String
    let state: ConversationProposal.State
    let source: AnswerSource
    @Environment(\.readerToggles) private var readerToggles
    @State private var expanded = false

    var body: some View {
        let gist = ConversationProposal.gist(plan)
        let steps = gist.steps > 0 ? "\(gist.steps) steps" : ""
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 10) {
                Button {
                    readerToggles.flip($expanded)
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "doc.text").foregroundStyle(.secondary)
                        Text("Plan").fontWeight(.semibold)
                        HStack(spacing: 0) {
                            Text(gist.title)
                            if !steps.isEmpty {
                                Text(gist.title.isEmpty ? steps : " · " + steps).layoutPriority(1)
                            }
                        }
                        .foregroundStyle(.secondary)
                        Spacer(minLength: 8)
                        Text(state.label)
                            .foregroundStyle(state == .approved ? Color.green : .secondary)
                            .layoutPriority(1)
                        ConversationChevron(expanded: expanded)
                    }
                    .lineLimit(1)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(["Plan", gist.title, steps, state.label].filter { !$0.isEmpty }.joined(separator: ", "))
                .accessibilityValue(expanded ? "Expanded" : "Collapsed")
                if expanded { ConversationProposalActions(plan: plan, state: state, source: source) }
            }
            .font(.footnote)
            if expanded {
                MarkdownText(plan).frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(.vertical, 10)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}
