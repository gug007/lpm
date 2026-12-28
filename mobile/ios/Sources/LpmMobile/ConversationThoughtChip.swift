import SwiftUI

/// The thought that came with a step, at the end of its line: a brain and how long it
/// took ("24s"), which opens to the words when the transcript kept them. The desktop's
/// ConversationThoughtLine.
struct ConversationThoughtChip: View {
    @Environment(\.readerToggles) private var readerToggles
    let tool: ConversationTool
    @Binding var open: Bool

    var body: some View {
        if tool.thinking.isEmpty {
            shown
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(tool.verb)
        } else {
            Button {
                readerToggles.flip($open)
            } label: { shown }
            .buttonStyle(.plain)
            .accessibilityLabel("\(open ? "Hide" : "Show") thinking, \(tool.verb)")
            .accessibilityValue(open ? "Expanded" : "Collapsed")
        }
    }

    private var shown: some View {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Image(systemName: "brain.head.profile")
                .font(.system(size: 10))
                .foregroundStyle(.tertiary)
                .accessibilityHidden(true)
            if let time = thoughtTime(tool.verb) {
                Text(time).foregroundStyle(.secondary)
            }
        }
        .font(.caption)
        .lineLimit(1)
        .fixedSize()
        .padding(.leading, 8)
        .frame(minWidth: 44, minHeight: 24, alignment: .trailing)
        .contentShape(Rectangle())
    }
}
