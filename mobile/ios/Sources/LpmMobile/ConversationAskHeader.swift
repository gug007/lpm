import SwiftUI

/// An agent that needs you for what can't be read off its screen: who, for how long, and
/// the way to the terminal to answer. A question that can be read is its card's own first
/// line instead (ConversationAskEnd). The desktop's ConversationAskHeader.
struct ConversationAskHeader: View {
    let agent: String
    /// Millis: when the agent began waiting.
    let since: Int?
    let open: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            AskDot()
            Text("\(agent) needs you")
                .fontWeight(.semibold)
                .foregroundStyle(.orange)
                .lineLimit(1)
            if let since { ConversationAskWait(since: since) }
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
