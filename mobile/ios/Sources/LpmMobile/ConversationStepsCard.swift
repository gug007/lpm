import SwiftUI

/// Neighbouring steps as plain lines, as the terminal draws them, each thought at the
/// end of the step it came with.
struct ConversationStepsCard: View {
    let steps: [ConversationStep]
    let live: Bool
    /// The edit whose diff shows under its line.
    var preview: String?
    let actions: ConversationRowActions

    var body: some View {
        VStack(spacing: 0) {
            ForEach(stepLines(steps)) { line in
                self.line(line.step, thought: line.thought?.tool)
            }
        }
        .environment(\.plainSteps, true)
    }

    @ViewBuilder
    private func line(_ step: ConversationStep, thought: ConversationTool?) -> some View {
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

private struct PlainStepsKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// Steps draw as plain lines rather than as a card's: subagents and teammates keep
    /// cards of their own.
    var plainSteps: Bool {
        get { self[PlainStepsKey.self] }
        set { self[PlainStepsKey.self] = newValue }
    }
}
