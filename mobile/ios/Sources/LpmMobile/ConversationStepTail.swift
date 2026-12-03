import SwiftUI

/// The last lines a running command printed, under its line, and the way to the
/// whole of it: the desktop's ConversationStepTail.
struct ConversationStepTail: View {
    let lines: [String]
    let onShowTerminal: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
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
            Button("Open in Terminal", action: onShowTerminal)
                .font(.footnote.weight(.semibold))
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
