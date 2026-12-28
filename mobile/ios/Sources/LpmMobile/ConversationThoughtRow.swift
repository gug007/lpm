import SwiftUI

/// What the agent thought before it acted, quieter than its steps: "Thought for
/// 31s" and the thought's first sentence, opening to the words when the transcript
/// kept them. The desktop's ConversationThought.
struct ConversationThoughtRow: View {
    @Environment(\.detailedChat) private var detailed
    @Environment(\.readerToggles) private var readerToggles
    let tool: ConversationTool
    var nested = false
    /// What the reader made of it; nil leaves it as the view of the chat draws it.
    @State private var picked: Bool?
    private var expanded: Bool { picked ?? detailed }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if tool.thinking.isEmpty {
                line
            } else {
                Button {
                    readerToggles(opens: !expanded)
                    picked = !expanded
                } label: {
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
        .padding(.vertical, nested ? 2 : 3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .preference(key: ConversationStepOpen.self, value: picked == true)
        .onChange(of: detailed) { picked = nil }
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
                (Text("· ").foregroundStyle(.tertiary) + Text(gist).foregroundStyle(.secondary))
                    .font(.subheadline)
                    .lineLimit(1)
            }
        }
        .frame(minHeight: 24)
    }
}
