import SwiftUI

/// Back to the end of a list the reader scrolled up from, with how many entries came
/// in since they left it and the newest of them.
struct JumpToEndButton: View {
    let count: Int
    /// The newest entry, in a few words.
    var newest: String?
    /// What became of a prompt sent from up here, in place of the count.
    var sent: ConversationSentNote?
    /// To a video that got ready meanwhile, which comes before the count.
    var ready: (() -> Void)?
    let action: () -> Void

    private var toVideo: (() -> Void)? { sent == nil ? ready : nil }

    var body: some View {
        Button(action: toVideo ?? action) {
            HStack(spacing: 5) {
                if toVideo != nil {
                    Image(systemName: "play.fill").imageScale(.small).foregroundStyle(AgentPause.tint)
                    Text("Video ready")
                } else {
                    Image(systemName: "arrow.down")
                    if let sent {
                        HStack(spacing: 4) {
                            Image(systemName: sent == .sent ? "checkmark" : "exclamationmark.circle")
                                .foregroundStyle(sent == .sent ? Color.green : .red)
                            Text(Self.words(sent)).foregroundStyle(sent == .sent ? Color.primary : .red)
                        }
                        .lineLimit(1)
                    } else if count > 0 {
                        (Text("\(count) new").monospacedDigit()
                            + Text(words.map { " · \($0)" } ?? "").fontWeight(.regular).foregroundStyle(.secondary))
                            .lineLimit(1)
                    }
                }
            }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(.primary)
            .padding(.horizontal, count > 0 || sent != nil || toVideo != nil ? 13 : 0)
            .frame(minWidth: 36, minHeight: 36)
            .background(.regularMaterial, in: Capsule())
            .overlay(Capsule().strokeBorder(Color.primary.opacity(0.08)))
            .shadow(color: .black.opacity(0.25), radius: 8, y: 3)
            .padding(4)
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(toVideo == nil ? "Scroll to Latest" : "Video ready")
        .accessibilityValue(toVideo == nil ? spoken : "")
    }

    private var words: String? { newest.flatMap { $0.isEmpty ? nil : $0 } }

    private var spoken: String {
        if let sent { return Self.words(sent) }
        return count > 0 ? ["\(count) new", words].compactMap { $0 }.joined(separator: ": ") : ""
    }

    private static func words(_ sent: ConversationSentNote) -> String {
        sent == .sent ? "Sent" : "Didn't reach the agent"
    }
}
