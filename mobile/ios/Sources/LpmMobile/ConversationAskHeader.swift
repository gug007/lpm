import SwiftUI

/// Who is waiting and for how long, in the one amber the card keeps, with the way to
/// the terminal for a question the list can't answer: the desktop's
/// ConversationAskHeader.
struct ConversationAskHeader: View {
    let agent: String
    /// A question is read off the screen; without one, the agent only needs you.
    let asking: Bool
    /// Millis: when the agent began waiting.
    let since: Int?
    let open: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            Circle()
                .fill(Color.orange)
                .frame(width: 7, height: 7)
                .padding(3)
                .background(Color.orange.opacity(0.18), in: Circle())
                .accessibilityHidden(true)
            Text(asking ? "\(agent) is asking" : "\(agent) needs you")
                .fontWeight(.semibold)
                .foregroundStyle(.orange)
                .lineLimit(1)
            if let since {
                HStack(spacing: 0) {
                    Text("· waiting ")
                    ElapsedText(since: since, until: nil)
                }
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .fixedSize()
            }
            Spacer(minLength: 8)
            Button(action: open) {
                Label("Terminal", systemImage: "apple.terminal")
                    .fontWeight(.medium)
            }
            .buttonStyle(.borderless)
            .foregroundStyle(.secondary)
            .fixedSize()
        }
        .font(.footnote)
    }
}
