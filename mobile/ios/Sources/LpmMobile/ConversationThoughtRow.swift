import SwiftUI

/// What the agent thought before it acted, quieter than its steps: "Thought for
/// 31s" and the thought's first sentence, opening to the words when the transcript
/// kept them. The desktop's ConversationThought.
struct ConversationThoughtRow: View {
    @Environment(\.plainSteps) private var plain
    let tool: ConversationTool
    var nested = false
    @State private var expanded = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if tool.thinking.isEmpty {
                line
            } else {
                Button { expanded.toggle() } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 7) {
                        line
                        Spacer(minLength: 4)
                        ConversationChevron(expanded: expanded)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityValue(expanded ? "Expanded" : "Collapsed")
                if expanded { ConversationThinking(text: tool.thinking) }
            }
        }
        .padding(.horizontal, nested || plain ? 0 : 10)
        .padding(.vertical, nested ? 2 : plain ? 3 : 7)
        .frame(maxWidth: .infinity, alignment: .leading)
        .preference(key: ConversationStepOpen.self, value: expanded)
    }

    private var line: some View {
        HStack(alignment: .firstTextBaseline, spacing: 7) {
            // As wide as a step's dot, so the words line up with theirs.
            Image(systemName: "brain.head.profile")
                .font(.system(size: 10))
                .foregroundStyle(.tertiary)
                .frame(width: 7)
                .accessibilityHidden(true)
            Text(tool.verb)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .layoutPriority(1)
            if let gist = thoughtGist(tool.thinking) {
                (Text("· ").foregroundStyle(.tertiary) + Text(gist).foregroundStyle(plain ? .secondary : .primary))
                    .font(.subheadline)
                    .lineLimit(1)
            }
        }
        .frame(minHeight: 24)
    }
}
