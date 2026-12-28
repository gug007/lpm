import SwiftUI

/// An answer written in the ask card, for a text box the agent's dialog has: a
/// question's own answer, or what a plan should change, which can also go with a
/// yes. Return sends it. In a pick-many question the text ticks its box, and
/// Submit still sends the answers. The desktop's ConversationAskInput.
struct AgentAskInput: View {
    let agent: String
    let option: AgentDialogOption
    let sending: Bool
    @Binding var text: String
    /// It takes the keyboard as it opens, but not when its card comes back with it.
    var focuses = true
    let onSend: (_ text: String, _ approve: Bool) -> Void
    let onClose: () -> Void
    @FocusState private var focused: Bool
    @Environment(\.isEnabled) private var enabled

    private var plan: Bool { option.approves }
    private var ticks: Bool { option.checked != nil }

    /// What the empty field says: the message box's words for it, without their ellipsis.
    static func prompt(_ option: AgentDialogOption, agent: String) -> String {
        let words = option.answerPlaceholder(agent: agent)
        return words.hasSuffix("…") ? String(words.dropLast()) : words
    }

    /// Text to send, or in a pick-many question nothing, which clears a box that held some.
    static func ready(_ text: String, in option: AgentDialogOption) -> Bool {
        !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            || (option.checked != nil && !(option.text ?? "").isEmpty)
    }

    var body: some View {
        let long = AskWords.isTooLong(text)
        let ready = Self.ready(text, in: option) && !long && !sending
        VStack(alignment: .leading, spacing: 8) {
            TextField(Self.prompt(option, agent: agent), text: $text, axis: .vertical)
                .font(.subheadline)
                .lineLimit(1...5)
                .textInputAutocapitalization(.sentences)
                .submitLabel(.send)
                .focused($focused)
                .accessibilityLabel(option.answerWhat)
                .padding(.horizontal, 10)
                .padding(.vertical, 8)
                .frame(minHeight: 36)
                .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                        .strokeBorder(Color.orange.opacity(0.45))
                }
                .onChange(of: text) { old, new in typed(old, new) }
            if long {
                Text(AskWords.tooLong)
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .fixedSize(horizontal: false, vertical: true)
            }
            FlowLayout(spacing: 6, centered: true) {
                button(ticks ? "Add" : "Send", fill: Color.orange.opacity(0.2), tint: .orange) { send(false) }
                    .disabled(!ready)
                if plan {
                    button("Approve with this feedback", fill: Color.primary.opacity(0.07), tint: .primary) {
                        send(true)
                    }
                    .disabled(!ready)
                }
                button("Cancel", fill: .clear, tint: .secondary, action: onClose)
                if sending {
                    ProgressView().controlSize(.small)
                }
            }
        }
        .onAppear { if focuses { focused = true } }
    }

    /// Return sends, as it does on the desktop; a newline pasted in reads as a space.
    private func typed(_ old: String, _ new: String) {
        guard new.contains(where: \.isNewline) else { return }
        let returned = new.count == old.count + 1
        let flat = returned ? new.filter { !$0.isNewline } : String(new.map { $0.isNewline ? " " : $0 })
        text = flat
        if returned { send(false, flat) }
    }

    private func send(_ approve: Bool, _ value: String? = nil) {
        let value = value ?? text
        guard enabled, !sending, Self.ready(value, in: option), !AskWords.isTooLong(value) else { return }
        onSend(value, approve)
    }

    private func button(_ title: String, fill: Color, tint: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.footnote.weight(.medium))
                .foregroundStyle(tint)
                .padding(.horizontal, 10)
                .frame(minHeight: 30)
                .background(fill, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .modifier(DimmedWhenDisabled())
    }
}

private struct DimmedWhenDisabled: ViewModifier {
    @Environment(\.isEnabled) private var enabled

    func body(content: Content) -> some View {
        content.opacity(enabled ? 1 : 0.45)
    }
}
