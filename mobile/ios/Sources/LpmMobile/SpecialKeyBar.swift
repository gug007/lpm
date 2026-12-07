import SwiftUI

/// Horizontally scrolling row of control keys. Each key sends its raw
/// escape/control sequence to the terminal immediately — independent of the
/// compose field — so Ctrl-C, Esc, and arrow navigation work without composing a
/// message. For an agent whose answers the Mac can read, the row ends with a copy
/// key. While the keyboard is open, a key pinned at the end closes it.
///
/// The terminal's keys are the reader's (KeyBarLayout.swift): the bar's own in the
/// order they chose, ctrl, which holds for the next key while `ctrlHeld`, and
/// commands, which go to `command`. Holding a key offers `edit`.
///
/// An agent tab that can show its conversation starts the row with the other view.
/// While the conversation shows, the row keeps the keys that stop the agent and
/// offers the reader's replies that go out as Send sends them, unless `reply` is
/// nil, and ends with the context meter of the conversation `context`.
struct SpecialKeyBar: View {
    let key: (String) -> Void
    let answers: AnswerSource?
    var view: Binding<TerminalViewMode>?
    var reply: ((String) -> Void)?
    var context: AnswerSource?
    var ctrlHeld = false
    var ctrl: (() -> Void)?
    var command: ((String) -> Void)?
    var edit: (() -> Void)?
    @StateObject private var keyboard = KeyboardObserver()
    @AppStorage(KeyBarPrefs.keysKey) private var keysRaw = ""
    @AppStorage(KeyBarPrefs.repliesKey) private var repliesRaw = ""

    private var chat: Bool { view?.wrappedValue == .conversation }

    var body: some View {
        HStack(spacing: 0) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    if let view {
                        viewSwitch(view)
                        Divider().frame(height: 18)
                    }
                    if chat {
                        barKey(.builtIn(.esc))
                        barKey(.builtIn(.ctrlC))
                        if let reply {
                            let replies = KeyBarPrefs.replies(repliesRaw)
                            if !replies.isEmpty { Divider().frame(height: 18) }
                            ForEach(Array(replies.enumerated()), id: \.offset) { _, text in replyChip(text, reply) }
                        }
                    } else {
                        let keys = KeyBarPrefs.keys(keysRaw)
                        ForEach(Array(keys.enumerated()), id: \.element.id) { index, item in
                            if index > 0, item.kind.isArrow != keys[index - 1].kind.isArrow {
                                Divider().frame(height: 18)
                            }
                            barKey(item)
                        }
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

    @ViewBuilder
    private func barKey(_ item: KeyBarKey) -> some View {
        switch item.kind {
        case .ctrl:
            cap(item.cap, spoken: item.spoken, held: ctrlHeld) { ctrl?() }
                .accessibilityAddTraits(ctrlHeld ? .isSelected : [])
                .editsKeys(edit)
        case .command:
            cap(item.cap, spoken: item.spoken) { command?(item.text) }
                .editsKeys(edit)
        default:
            if let symbol = item.kind.symbol {
                arrow(symbol, item.spoken, repeats: true) { key(item.kind.sequence) }
            } else {
                cap(item.cap, spoken: item.spoken) { key(item.kind.sequence) }
                    .editsKeys(edit)
            }
        }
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
                .lineLimit(1)
                .padding(.horizontal, 13)
                .frame(height: 32)
                .background(Color(.tertiarySystemFill))
                .clipShape(Capsule())
        }
        .buttonStyle(.plain)
        .foregroundStyle(.primary)
        .editsKeys(edit)
    }

    private func cap(_ label: String, spoken: String, held: Bool = false,
                     _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label)
                .font(.system(size: 13, weight: .medium, design: .rounded))
                .lineLimit(1)
                .fixedSize()
                .frame(minWidth: 34)
                .padding(.vertical, 7)
                .padding(.horizontal, 9)
                .background(held ? Color.accentColor : Color(.tertiarySystemFill))
                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
        .buttonStyle(.plain)
        .foregroundStyle(held ? Color.white : Color.primary)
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

private extension View {
    /// Holding a key offers to edit the bar. An arrow repeats while held, so it doesn't.
    @ViewBuilder
    func editsKeys(_ edit: (() -> Void)?) -> some View {
        if let edit {
            contextMenu {
                Button(action: edit) { Label("Edit Keys…", systemImage: "slider.horizontal.3") }
            }
        } else {
            self
        }
    }
}
