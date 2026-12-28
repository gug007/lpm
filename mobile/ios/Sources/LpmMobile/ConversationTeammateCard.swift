import SwiftUI

/// What another Claude session on the team sent: who, how its turn went, and what
/// it wrote, folded to its first lines when long. It isn't the person's, so it sits
/// with the agent's entries, with nothing to edit or rewind to.
struct ConversationTeammateCard: View {
    let message: ConversationTeammateMessage
    let time: String?
    @Environment(\.readerToggles) private var readerToggles
    @State private var expanded = false

    /// Past about three lines of the desktop's column, it folds to them.
    private static let foldChars = 280

    private var failed: Bool { message.state == .failed }
    private var long: Bool {
        !failed && (message.text.count > Self.foldChars || message.text.trimmingCharacters(in: .whitespacesAndNewlines)
            .contains(where: \.isNewline))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 7) {
                Image(systemName: "person.2")
                    .foregroundStyle(message.tint.accent)
                    .accessibilityHidden(true)
                Text(message.name)
                    .fontWeight(.semibold)
                    .foregroundStyle(message.tint.text)
                    .lineLimit(1)
                ConversationTeammateTag(state: message.state)
                Spacer(minLength: 8)
                if let time {
                    Text(time).font(.caption).monospacedDigit().foregroundStyle(.tertiary)
                }
                if !message.text.isEmpty {
                    CopyIconButton(text: message.text, label: "Copy")
                        .padding(.vertical, -14)
                        .padding(.trailing, -10)
                }
            }
            .font(.subheadline)
            if !message.summary.isEmpty {
                Text(message.summary)
                    .font(.subheadline.weight(.semibold))
                    .textSelection(.enabled)
            }
            if failed {
                Text(message.text)
                    .font(.subheadline)
                    .foregroundStyle(.red)
                    .textSelection(.enabled)
            } else if !message.text.isEmpty {
                if long, !expanded {
                    Text(MarkdownText.plainText(message.text)).lineLimit(3)
                } else {
                    MarkdownText(message.text)
                }
                if long {
                    Button {
                        readerToggles.flip($expanded)
                    } label: {
                        Text(expanded ? "Show Less" : "Show All")
                            .font(.caption)
                            .foregroundStyle(.blue)
                            .frame(minHeight: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityValue(expanded ? "Expanded" : "Collapsed")
                    .padding(.vertical, -10)
                }
            }
        }
        .padding(.vertical, 10)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay {
            if failed {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(Color.red.opacity(0.35), lineWidth: 1)
            }
        }
    }
}
