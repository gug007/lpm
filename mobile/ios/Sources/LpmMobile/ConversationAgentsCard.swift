import SwiftUI

/// Subagents sent off together, on one card: how many and how many still work, then
/// a line each, what it was asked and where it is. A line opens to what it found.
struct ConversationAgentsCard: View {
    let source: AnswerSource
    let items: [ConversationItem]
    let live: Bool
    let onOpenPath: (String) -> Void

    var body: some View {
        ConversationGroupCard(icon: "cpu") {
            Text("\(items.count) agents").fontWeight(.semibold)
                + Text(" · \(agentsStatus(items, live: live))").foregroundStyle(.secondary)
        } rows: {
            ForEach(items) { item in
                ConversationHairline()
                if let tool = item.tool {
                    ConversationAgentRow(source: source, item: item, tool: tool, live: live, onOpenPath: onOpenPath)
                }
            }
        }
    }
}
