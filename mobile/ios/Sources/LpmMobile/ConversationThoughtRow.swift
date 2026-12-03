import SwiftUI

/// What the agent thought before it acted, quieter than its steps: "Thought for
/// 31s", opening to the words when the transcript kept them. The desktop's
/// ConversationThought.
struct ConversationThoughtRow: View {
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
                if expanded {
                    MarkdownText(tool.thinking)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .padding(.leading, 10)
                        .overlay(alignment: .leading) {
                            Rectangle().fill(Color.primary.opacity(0.12)).frame(width: 2)
                        }
                        .padding(.leading, 2)
                }
            }
        }
        .padding(.horizontal, nested ? 0 : 10)
        .padding(.vertical, nested ? 2 : 7)
        .frame(maxWidth: .infinity, alignment: .leading)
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
        }
        .frame(minHeight: 24)
    }
}
