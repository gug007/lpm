import SwiftUI

/// The question a reply ends on, whole, over the composer: beside the answers it offers,
/// which go as they are, or over them when it needs the line to itself. The composer
/// takes any other. It folds to one line, `folded`, to leave the chat the room. While
/// the agent waits at its own input, how long it has and how its terminal's screen ends,
/// a tap away. The desktop's ConversationAskQuestion.
struct ConversationAskQuestion: View {
    let agent: String
    /// Millis: when the agent began waiting.
    let since: Int?
    let question: ClosingQuestion
    /// How the terminal's screen ends; nil once the agent finished.
    let screen: [String]?
    let folded: Bool
    let onFold: (Bool) -> Void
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
        } else if folded {
            fold
        } else {
            VStack(alignment: .leading, spacing: 8) {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 12) {
                        asks(lines: 1)
                        Spacer(minLength: 0)
                        HStack(spacing: 8) { answers }
                            .fixedSize()
                        toggles
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        asks(lines: nil)
                        HStack(spacing: 8) {
                            FlowLayout(spacing: 8, centered: true) { answers }
                            Spacer(minLength: 0)
                            toggles
                        }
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

    /// The question in its one line, which a tap opens again.
    private var fold: some View {
        Button { onFold(false) } label: {
            HStack(spacing: 8) {
                asks(lines: 1)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right")
                    .imageScale(.small)
                    .foregroundStyle(.secondary)
            }
            .font(.footnote)
            .modifier(AskCardFrame(vertical: 9))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Show \(agent)'s question: \(question.short)")
    }

    private func asks(lines: Int?) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            AskDot()
                .alignmentGuide(.firstTextBaseline) { $0[.bottom] + 2 }
            Text(question.short)
                .font(.subheadline.weight(.semibold))
                .lineLimit(lines)
                .fixedSize(horizontal: false, vertical: lines == nil)
                .accessibilityLabel(question.question)
            if let since { ConversationAskWait(since: since) }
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

    private var toggles: some View {
        HStack(spacing: 0) {
            toggle
            Button { onFold(true) } label: {
                Image(systemName: "chevron.down")
                    .imageScale(.small)
                    .frame(minWidth: 32, minHeight: 28)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.borderless)
            .foregroundStyle(.secondary)
            .accessibilityLabel("Fold the Question")
        }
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
