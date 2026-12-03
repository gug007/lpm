import SwiftUI

/// Horizontally scrolling row of control keys. Each key sends its raw
/// escape/control sequence to the terminal immediately — independent of the
/// compose field — so Ctrl-C, Esc, and arrow navigation work without composing a
/// message. For an agent whose answers the Mac can read, the row ends with a copy
/// key. While the keyboard is open, a key pinned at the end closes it.
///
/// An agent tab that can show its conversation starts the row with the other view.
/// While the conversation shows, the row keeps the keys that stop the agent and
/// offers replies that go out as Send sends them, unless `reply` is nil, and ends
/// with the context meter of the conversation `context`.
struct SpecialKeyBar: View {
    let key: (String) -> Void
    let answers: AnswerSource?
    var view: Binding<TerminalViewMode>?
    var reply: ((String) -> Void)?
    var context: AnswerSource?
    @StateObject private var keyboard = KeyboardObserver()

    static let replies = ["Yes", "No", "Continue"]

    private var chat: Bool { view?.wrappedValue == .conversation }

    var body: some View {
        HStack(spacing: 0) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    if let view {
                        viewSwitch(view)
                        Divider().frame(height: 18)
                    }
                    cap("esc", spoken: "Escape") { key("\u{1b}") }
                    if chat {
                        cap("⌃C", spoken: "Control C") { key("\u{03}") }
                        if let reply {
                            Divider().frame(height: 18)
                            ForEach(Self.replies, id: \.self) { text in replyChip(text, reply) }
                        }
                    } else {
                        cap("tab", spoken: "Tab") { key("\t") }
                        cap("⇧⇥", spoken: "Shift Tab") { key("\u{1b}[Z") }
                        cap("⌃C", spoken: "Control C") { key("\u{03}") }
                        cap("⏎", spoken: "Return") { key("\r") }
                        Divider().frame(height: 18)
                        arrow("chevron.up", "Up", repeats: true) { key("\u{1b}[A") }
                        arrow("chevron.down", "Down", repeats: true) { key("\u{1b}[B") }
                        arrow("chevron.left", "Left", repeats: true) { key("\u{1b}[D") }
                        arrow("chevron.right", "Right", repeats: true) { key("\u{1b}[C") }
                    }
                    if let answers {
                        Divider().frame(height: 18)
                        CopyAnswerKey(source: answers)
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
            }
            if chat, let context {
                ComposerContextRing(source: context)
                    .padding(.trailing, keyboard.isShown ? 4 : 12)
            }
            if keyboard.isShown {
                Divider().frame(height: 18)
                arrow("keyboard.chevron.compact.down", "Hide keyboard", action: Keyboard.dismiss)
                    .padding(.horizontal, 12)
            }
        }
        // The scroll view runs on under the side safe areas, which on a closed iPhone
        // Duo hold the vertical toolbar: end the row where the message field ends.
        .clipped()
        .swipeDownDismissesKeyboard()
    }

    /// Names the view it goes to.
    private func viewSwitch(_ mode: Binding<TerminalViewMode>) -> some View {
        let other: TerminalViewMode = mode.wrappedValue == .terminal ? .conversation : .terminal
        return Button { mode.wrappedValue = other } label: {
            HStack(spacing: 5) {
                Image(systemName: other.systemImage)
                    .font(.system(size: 13, weight: .semibold))
                Text(other.label)
                    .font(.system(size: 13, weight: .semibold))
            }
            .padding(.horizontal, 11)
            .frame(height: 32)
            .background(Color.accentColor.opacity(0.18))
            .clipShape(Capsule())
        }
        .buttonStyle(.plain)
        .foregroundStyle(Color.accentColor)
        .accessibilityLabel(other.label)
    }

    private func replyChip(_ text: String, _ reply: @escaping (String) -> Void) -> some View {
        Button { reply(text) } label: {
            Text(text)
                .font(.system(size: 14))
                .padding(.horizontal, 13)
                .frame(height: 32)
                .background(Color(.tertiarySystemFill))
                .clipShape(Capsule())
        }
        .buttonStyle(.plain)
        .foregroundStyle(.primary)
    }

    private func cap(_ label: String, spoken: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label)
                .font(.system(size: 13, weight: .medium, design: .rounded))
                .frame(minWidth: 34)
                .padding(.vertical, 7)
                .padding(.horizontal, 9)
                .background(Color(.tertiarySystemFill))
                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
        .buttonStyle(.plain)
        .foregroundStyle(.primary)
        .accessibilityLabel(spoken)
    }

    private func arrow(_ systemName: String, _ label: String, repeats: Bool = false,
                       action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: 13, weight: .semibold))
                .frame(width: 38, height: 32)
                .background(Color(.tertiarySystemFill))
                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
        .buttonStyle(.plain)
        .buttonRepeatBehavior(repeats ? .enabled : .automatic)
        .foregroundStyle(.primary)
        .accessibilityLabel(label)
    }
}
