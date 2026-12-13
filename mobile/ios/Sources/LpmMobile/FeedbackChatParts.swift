import SwiftUI

/// The links Send feedback's chat offers: the video lessons and news from lpm's maker.
enum FeedbackLinks {
    static let lessons = URL(string: "https://lpm.cx/lessons")!
    static let makerX = URL(string: "https://x.com/gurgenabagyan")!
    static let makerLinkedIn = URL(string: "https://www.linkedin.com/in/gug007/")!
}

/// lpm's mark, as the desktop's feedback chat draws it beside each reply.
struct FeedbackMark: View {
    let size: CGFloat

    var body: some View {
        Text("lpm")
            .font(.system(size: size * 0.32, weight: .bold))
            .tracking(-0.3)
            .foregroundStyle(Color(.systemBackground))
            .frame(width: size, height: size)
            .background(Color(.label), in: RoundedRectangle(cornerRadius: size * 0.29, style: .continuous))
            .accessibilityHidden(true)
    }
}

/// Who the chat is with, and the promise: most bugs are fixed within a day.
struct FeedbackTeamHeader: View {
    private static let tint = ActionTint("green")
    static var green: Color { tint?.accent ?? .green }
    static var greenText: Color { tint?.text ?? .green }

    var body: some View {
        HStack(spacing: 12) {
            FeedbackMark(size: 38)
                .overlay(alignment: .bottomTrailing) {
                    Circle()
                        .fill(Self.green)
                        .frame(width: 11, height: 11)
                        .overlay(Circle().strokeBorder(Color(.systemBackground), lineWidth: 2))
                        .offset(x: 2, y: 2)
                }
            VStack(alignment: .leading, spacing: 2) {
                Text("Send feedback to the lpm team")
                    .font(.subheadline.weight(.semibold))
                Text("Most bugs are fixed within a day")
                    .font(.footnote)
                    .foregroundStyle(Self.greenText)
            }
        }
    }
}

/// A message from lpm: the mark, then the words in a bubble.
struct FeedbackBotBubble<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            FeedbackMark(size: 24)
            content
                .font(.subheadline)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(
                    Color(.secondarySystemBackground),
                    in: UnevenRoundedRectangle(topLeadingRadius: 4, bottomLeadingRadius: 14, bottomTrailingRadius: 14, topTrailingRadius: 14)
                )
            Spacer(minLength: 0)
        }
    }
}

/// The GitHub post the message opens: where it goes, its title and what else it
/// carries, a way to pick another kind, and the button that opens it.
struct FeedbackIssueCard: View {
    let kind: FeedbackKind
    let title: String
    let meta: String
    let pick: (FeedbackKind) -> Void
    let submit: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 6) {
                Label("Opens as a \(kind.target)", systemImage: kind == .bug ? "smallcircle.circle" : "bubble.left.and.bubble.right")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                Text(title)
                    .font(.subheadline.weight(.semibold))
                Text("Your whole message, plus \(meta)")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            Divider()
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 10) {
                    Text("Not right?")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Picker("Kind", selection: Binding(get: { kind }, set: pick)) {
                        ForEach(FeedbackKind.allCases) { Text($0.title).tag($0) }
                    }
                    .pickerStyle(.segmented)
                }
                Button(action: submit) {
                    Label(kind.opens, systemImage: "arrow.up.right.square")
                        .fontWeight(.semibold)
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .disabled(title.isEmpty)
            }
            .padding(14)
        }
        .background(Color(.secondarySystemBackground).opacity(0.5), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Color(.separator)))
        .padding(.leading, 34)
    }
}

/// Telling a friend about lpm, and where its news is posted.
struct FeedbackShareReply: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Enjoying lpm? Tell a friend:")
            ShareLink(item: HelpSection.tellFriendLink, message: Text(HelpSection.tellFriendMessage)) {
                Label("Tell a Friend", systemImage: "square.and.arrow.up")
            }
            .buttonStyle(.bordered)
            .controlSize(.small)
            HStack(spacing: 14) {
                Text("Follow lpm news on")
                    .foregroundStyle(.secondary)
                Link("X", destination: FeedbackLinks.makerX)
                    .accessibilityLabel("lpm's maker on X")
                Link("LinkedIn", destination: FeedbackLinks.makerLinkedIn)
                    .accessibilityLabel("lpm's maker on LinkedIn")
            }
            .font(.footnote)
        }
    }
}

/// The message box: what to write, a send button, and that nothing is posted yet.
struct FeedbackComposerBar: View {
    @Binding var text: String
    var focused: FocusState<Bool>.Binding
    let onSend: () -> Void

    private var empty: Bool { text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .bottom, spacing: 8) {
                TextField("What happened, what you'd like, or what you want to know…", text: $text, axis: .vertical)
                    .lineLimit(2...6)
                    .focused(focused)
                    .padding(.vertical, 8)
                Button(action: onSend) {
                    Image(systemName: "arrow.up")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(Color(.systemBackground))
                        .frame(width: 32, height: 32)
                        .background(Color(.label), in: Circle())
                }
                .disabled(empty)
                .opacity(empty ? 0.35 : 1)
                .accessibilityLabel("Send")
                .padding(.bottom, 4)
            }
            .padding(.leading, 14)
            .padding(.trailing, 6)
            .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            Text("Nothing is posted until you open it on GitHub")
                .font(.caption2)
                .foregroundStyle(.secondary)
                .padding(.leading, 4)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .background(.bar)
    }
}
