import SwiftUI

/// The card neighbouring steps share, a line each with a hairline between.
struct ConversationStepsCard: View {
    let steps: [ConversationStep]
    let live: Bool
    /// The edit whose diff shows under its line.
    var preview: String?
    let actions: ConversationRowActions

    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(steps.enumerated()), id: \.element.id) { index, step in
                if index > 0 { ConversationHairline() }
                line(step)
            }
        }
        .background(Color.primary.opacity(0.05))
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
    }

    @ViewBuilder
    private func line(_ step: ConversationStep) -> some View {
        switch step {
        case .tool(let item):
            if let tool = item.tool, tool.isThought {
                ConversationThoughtRow(tool: tool)
            } else if let tool = item.tool {
                ConversationToolRow(source: actions.source, item: item, tool: tool, live: live,
                                    onOpenPath: actions.onOpenPath, onShowTerminal: actions.onShowTerminal,
                                    previews: item.id == preview, onReview: actions.onReview)
                    .equatable()
            }
        case .lookups(let items):
            ConversationCalls(source: actions.source, items: items, live: live, onOpenPath: actions.onOpenPath)
                .equatable()
        case .commands(let items):
            ConversationCalls(source: actions.source, items: items, commands: true, live: live,
                              onOpenPath: actions.onOpenPath)
                .equatable()
        case .edits(let items):
            ConversationEdits(source: actions.source, items: items, live: live, onOpenPath: actions.onOpenPath)
                .equatable()
        }
    }
}

/// The rule between a card's lines.
struct ConversationHairline: View {
    var body: some View {
        Rectangle()
            .fill(Color.primary.opacity(0.09))
            .frame(height: 1)
            .accessibilityHidden(true)
    }
}
