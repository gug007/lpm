import SwiftUI

/// What teammates sent, delivered together, as the desktop draws it: one message as
/// a card of its own, a teammate going idle with nothing to say as a quiet line, and
/// several as one card with a line each.
struct ConversationTeammates: View {
    let messages: [ConversationTeammateMessage]
    let at: Date?

    private var time: String? { at?.formatted(date: .omitted, time: .shortened) }

    var body: some View {
        if messages.count == 1, let only = messages.first {
            if only.state == .idle, only.text.isEmpty {
                idle(only)
            } else {
                ConversationTeammateCard(message: only, time: time)
            }
        } else {
            ConversationGroupCard(icon: "person.2") {
                Text(conversationCount(messages.count, "teammate message", "teammate messages"))
                    .fontWeight(.semibold)
                Spacer(minLength: 8)
                if let time {
                    Text(time).font(.caption).monospacedDigit().foregroundStyle(.tertiary)
                }
            } rows: {
                ForEach(Array(messages.enumerated()), id: \.offset) { _, message in
                    ConversationHairline()
                    ConversationTeammateRow(message: message)
                }
            }
        }
    }

    private func idle(_ message: ConversationTeammateMessage) -> some View {
        HStack(spacing: 6) {
            Circle().fill(message.tint.accent).frame(width: 7, height: 7).accessibilityHidden(true)
            Text(message.name).fontWeight(.semibold).foregroundStyle(message.tint.text)
                + Text(" went idle" + (time.map { " · \($0)" } ?? "")).foregroundStyle(.secondary)
        }
        .font(.caption)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }
}
