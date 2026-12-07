import SwiftUI

/// Under "needs you" when what the agent asks can't be read as a choice: how its
/// screen ends, enough to tell whether it can wait without opening the terminal:
/// the desktop's ConversationScreenTail.
struct ConversationScreenTail: View {
    let lines: [String]

    var body: some View {
        Text(lines.joined(separator: "\n"))
            .font(.system(.caption, design: .monospaced))
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}
