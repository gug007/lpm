import SwiftUI

/// Under a running command's line: the command when the line says what it's for, as
/// the terminal's ⎿ line does, and the last lines it printed: the desktop's
/// ConversationStepTail.
struct ConversationStepTail: View {
    var command = ""
    let lines: [String]

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if !command.isEmpty {
                Text("⎿ $ \(command)")
                    .font(.system(.caption, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .truncationMode(.tail)
                    .accessibilityLabel(command)
            }
            if !lines.isEmpty {
                VStack(alignment: .leading, spacing: 1) {
                    ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                        Text(line)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                }
                .font(.system(.caption, design: .monospaced))
                .foregroundStyle(.secondary)
                .padding(.leading, 8)
                .overlay(alignment: .leading) {
                    Rectangle().fill(Color.primary.opacity(0.15)).frame(width: 2)
                }
                .accessibilityElement(children: .combine)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// How long a command has been running, from when the agent started it.
struct ConversationStepClock: View {
    let since: Date
    var font: Font = .footnote
    var style: HierarchicalShapeStyle = .secondary

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            Text(formatDuration(max(0, Int(context.date.timeIntervalSince(since)))))
                .font(font)
                .monospacedDigit()
                .foregroundStyle(style)
        }
    }
}
