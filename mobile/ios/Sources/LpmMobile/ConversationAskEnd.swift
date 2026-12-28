import SwiftUI

/// At the end of a question card's first line: which of several it is, how long the
/// agent has waited, and the way to the terminal for a question the card can't answer.
/// The desktop's ConversationAskEnd.
struct ConversationAskEnd: View {
    /// "1 of 3", with more like it to come.
    var place: String?
    /// Millis: when the agent began waiting.
    let since: Int?
    let open: () -> Void

    var body: some View {
        HStack(spacing: 6) {
            if let place {
                Text(place)
                    .font(.caption.weight(.semibold))
                    .monospacedDigit()
                    .foregroundStyle(.orange)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 2)
                    .background(Color.orange.opacity(0.16), in: Capsule())
            }
            AskDot()
            if let since {
                ElapsedText(since: since, until: nil)
                    .foregroundStyle(.secondary)
                    .accessibilityElement(children: .contain)
                    .accessibilityLabel("Waiting")
            }
            Button(action: open) {
                Image(systemName: "apple.terminal")
                    .frame(width: 32, height: 28)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.borderless)
            .foregroundStyle(.secondary)
            .accessibilityLabel("Answer in Terminal")
            .padding(.trailing, -4)
        }
        .font(.footnote)
        .lineLimit(1)
        .fixedSize()
        .padding(.vertical, -4)
    }
}
