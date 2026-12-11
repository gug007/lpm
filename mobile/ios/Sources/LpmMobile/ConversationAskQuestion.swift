import SwiftUI

/// The question a reply ends on, in a line over the composer: the reply asks it whole,
/// so this only names it, beside the answers it offers, which go as they are. The
/// composer takes any other. While the agent waits at its own input, how long it has
/// and how its terminal's screen ends, a tap away. The desktop's ConversationAskQuestion.
struct ConversationAskQuestion: View {
    let agent: String
    /// Millis: when the agent began waiting.
    let since: Int?
    let question: ClosingQuestion
    /// How the terminal's screen ends; nil once the agent finished.
    let screen: [String]?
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
                .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: 8) {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 12) {
                        asks(lines: 1)
                        Spacer(minLength: 0)
                        HStack(spacing: 8) { answers }
                            .fixedSize()
                        toggle
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 8) {
                            asks(lines: 2)
                            Spacer(minLength: 0)
                            toggle
                        }
                        FlowLayout(spacing: 8, centered: true) { answers }
                    }
                }
                if showsScreen, let screen {
                    if !screen.isEmpty { ConversationScreenTail(lines: screen) }
                    Button("Answer in Terminal", action: open)
                        .fontWeight(.medium)
                        .buttonStyle(.borderless)
                }
            }
            .font(.footnote)
            .modifier(AskCardFrame(vertical: 9))
            .accessibilityElement(children: .contain)
            .accessibilityLabel("\(agent)'s question")
        }
    }

    private func asks(lines: Int) -> some View {
        HStack(spacing: 8) {
            AskDot()
            Text(question.short)
                .font(.subheadline.weight(.semibold))
                .lineLimit(lines)
                .accessibilityLabel(question.question)
            if let since {
                HStack(spacing: 0) {
                    Text("· waiting ")
                    ElapsedText(since: since, until: nil)
                }
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .fixedSize()
            }
        }
    }

    @ViewBuilder
    private var answers: some View {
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

    @ViewBuilder
    private var toggle: some View {
        if screen != nil {
            Button { showsScreen.toggle() } label: {
                HStack(spacing: 4) {
                    Image(systemName: "apple.terminal")
                    Image(systemName: "chevron.down")
                        .imageScale(.small)
                        .rotationEffect(.degrees(showsScreen ? 180 : 0))
                }
                .frame(minWidth: 36, minHeight: 28)
                .contentShape(Rectangle())
            }
            .buttonStyle(.borderless)
            .foregroundStyle(.secondary)
            .accessibilityLabel("Terminal Screen")
            .accessibilityValue(showsScreen ? "Shown" : "Hidden")
        }
    }
}
