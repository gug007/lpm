import SwiftUI

/// The card neighbouring steps share, a line each with a hairline between. The
/// compact chat draws them as plain lines, as the terminal does, each thought at the
/// end of the step it came with. Where it `joins` more of the same run, the card goes on.
struct ConversationStepsCard: View {
    @AppStorage(ConversationDensity.storageKey) private var density = ConversationDensity.standard
    let steps: [ConversationStep]
    let live: Bool
    /// The edit whose diff shows under its line.
    var preview: String?
    var joins: ConversationStepJoins?
    let actions: ConversationRowActions

    var body: some View {
        if density == .compact {
            VStack(spacing: 0) {
                ForEach(stepLines(steps)) { line in
                    self.line(line.step, thought: line.thought?.tool)
                }
            }
            .environment(\.plainSteps, true)
        } else {
            let above = joins?.above == true
            let below = joins?.below == true
            VStack(spacing: 0) {
                ForEach(Array(steps.enumerated()), id: \.element.id) { index, step in
                    if index > 0 || above { ConversationHairline() }
                    line(step)
                }
            }
            .background(Color.primary.opacity(0.05))
            .clipShape(UnevenRoundedRectangle(topLeadingRadius: above ? 0 : 10, bottomLeadingRadius: below ? 0 : 10,
                                              bottomTrailingRadius: below ? 0 : 10, topTrailingRadius: above ? 0 : 10,
                                              style: .continuous))
        }
    }

    @ViewBuilder
    private func line(_ step: ConversationStep, thought: ConversationTool? = nil) -> some View {
        switch step {
        case .tool(let item):
            if let tool = item.tool, tool.isThought {
                ConversationThoughtRow(tool: tool)
            } else if let tool = item.tool {
                ConversationToolRow(source: actions.source, item: item, tool: tool, live: live,
                                    onOpenPath: actions.onOpenPath,
                                    previews: item.id == preview, onReview: actions.onReview, thought: thought)
                    .equatable()
            }
        case .lookups(let items):
            ConversationCalls(source: actions.source, items: items, live: live, onOpenPath: actions.onOpenPath,
                              thought: thought)
                .equatable()
        case .commands(let items):
            ConversationCalls(source: actions.source, items: items, commands: true, live: live,
                              onOpenPath: actions.onOpenPath, thought: thought)
                .equatable()
        case .edits(let items):
            ConversationEdits(source: actions.source, items: items, live: live, onOpenPath: actions.onOpenPath,
                              thought: thought)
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
