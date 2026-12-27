import SwiftUI

/// Who is waiting and for how long, in the one amber the card keeps, with the way to
/// the terminal for a question the card can't answer: the desktop's ConversationAskHeader.
struct ConversationAskHeader: View {
    let agent: String
    /// A question is read off the screen; without one, the agent only needs you.
    let asking: Bool
    /// "1 of 3", with more like it to come.
    var place: String? = nil
    /// Millis: when the agent began waiting.
    let since: Int?
    let open: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            AskDot()
            Text(asking ? "\(agent) is asking" : "\(agent) needs you")
                .fontWeight(.semibold)
                .foregroundStyle(.orange)
                .lineLimit(1)
            if let place {
                Text("· \(place)")
                    .foregroundStyle(.secondary)
                    .monospacedDigit()
                    .fixedSize()
            }
            if let since { ConversationAskWait(since: since, short: place != nil) }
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
