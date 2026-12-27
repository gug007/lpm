import SwiftUI

/// Edits made one after another in a finished turn, as one line: "Edited 5 files"
/// +24 −2. The turn's end lists the files; this opens to the edits.
struct ConversationEdits: View, Equatable {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.askedStep) private var asked
    let source: AnswerSource
    let items: [ConversationItem]
    let live: Bool
    let onOpenPath: (String) -> Void
    /// The thought that came with them, at the line's end.
    var thought: ConversationTool?

    static func == (a: Self, b: Self) -> Bool {
        a.items == b.items && a.live == b.live && a.source == b.source && a.thought == b.thought
    }

    var body: some View {
        let sum = ConversationEditsSum(items)
        let waits = items.contains { asked.waits($0, live: live) }
        ConversationStepLine(state: .done, running: false, waits: waits, spoken: spoken(sum), thought: thought) { _ in
            Text(sum.label)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .lineLimit(typeSize.isAccessibilitySize ? 3 : 1)
            if waits { ConversationWaitsLabel() }
            if sum.added > 0 || sum.removed > 0 {
                DiffStat(added: sum.added, removed: sum.removed)
                    .font(.footnote)
                    .layoutPriority(1)
            }
        } detail: {
            ForEach(items) { item in
                if let tool = item.tool {
                    ConversationToolRow(source: source, item: item, tool: tool, live: live, nested: true,
                                        onOpenPath: onOpenPath)
                }
            }
        }
    }

    private func spoken(_ sum: ConversationEditsSum) -> String {
        guard sum.added > 0 || sum.removed > 0 else { return sum.label }
        return "\(sum.label), \(sum.added) added, \(sum.removed) removed"
    }
}
