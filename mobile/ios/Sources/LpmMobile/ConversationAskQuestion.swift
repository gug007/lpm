import SwiftUI

/// A waiting agent whose reply ends on a question, with no dialog on its screen: it
/// waits at its own input, so the card asks the question, the answers it offers go as
/// they are, and the composer takes any other. The terminal's screen is a tap away.
/// The desktop's ConversationAskQuestion.
struct ConversationAskQuestion: View {
    let agent: String
    /// Millis: when the agent began waiting.
    let since: Int?
    let question: ClosingQuestion
    /// How the terminal's screen ends.
    let screen: [String]
    let onSend: (String) -> Bool
    let onAnswer: () -> Void
    let open: () -> Void
    @State private var showsScreen = false
    @State private var sent = false

    var body: some View {
        if sent {
            Text("Sent")
                .font(.footnote)
                .foregroundStyle(.secondary)
        } else {
            VStack(alignment: .leading, spacing: 10) {
                ConversationAskHeader(agent: agent, asking: true, since: since, open: open, screen: $showsScreen)
                Text(question.question)
                    .font(.subheadline.weight(.semibold))
                    .fixedSize(horizontal: false, vertical: true)
                FlowLayout(spacing: 8, centered: true) {
                    ForEach(question.options, id: \.self) { option in
                        Button(option) { if onSend(option) { sent = true } }
                            .fontWeight(.medium)
                            .buttonStyle(.bordered)
                            .buttonBorderShape(.capsule)
                            .controlSize(.small)
                            .tint(.primary)
                    }
                    Button(question.options.isEmpty ? "Reply below…" : "Something else…", action: onAnswer)
                        .fontWeight(.medium)
                        .buttonStyle(.borderless)
                }
                .font(.footnote)
                if showsScreen {
                    if !screen.isEmpty { ConversationScreenTail(lines: screen) }
                    Button("Answer in Terminal", action: open)
                        .font(.footnote.weight(.medium))
                        .buttonStyle(.borderless)
                }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.primary.opacity(0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(Color.orange.opacity(0.32))
            }
            .accessibilityElement(children: .contain)
            .accessibilityLabel("\(agent)'s question")
        }
    }
}
