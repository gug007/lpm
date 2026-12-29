import SwiftUI

extension AgentDialog {
    /// Its answers explain themselves, or one is written: rows, with a ring on the one
    /// Enter would pick. The desktop's listsOptions.
    var listsOptions: Bool {
        preview != nil || options.contains { !$0.description.isEmpty || $0.input || $0.chat }
    }
}

extension AgentDialogOption {
    /// What an answer means, under its label: the agent's description, or what its text box
    /// holds, or that it's one to type in the terminal.
    func meaning(writesHere: Bool) -> String {
        guard typed, description.isEmpty else { return description }
        guard writesHere, input else { return "Type it in the terminal" }
        return text.map { $0.isEmpty ? "" : "“\($0)”" } ?? ""
    }

    /// The card fills it with its amber: the one Enter would pick, among plain answers.
    func fills(listed: Bool) -> Bool { !listed && !boxed && selected }
}

/// One answer of an agent's question, as its card draws it: the key that picks it, its
/// words, and in a pick-many question its box. The one Enter would pick is filled with
/// the card's amber, or among answers that explain themselves ringed, as are a pick-many
/// question's ticked ones. The desktop's ConversationAskOption.
struct AgentAskOption: View {
    let option: AgentDialogOption
    /// Its question's answers explain themselves (AgentDialog.listsOptions).
    var listed = true
    /// A pen closes its end (ConversationAskPen).
    var joined = false
    /// Text boxes are written here, not in the terminal.
    let writesHere: Bool
    let hint: String
    var sending = false
    /// Another answer is on its way.
    var dimmed = false
    let onPick: () -> Void

    private var meaning: String { option.meaning(writesHere: writesHere) }
    private var submits: Bool { option.key == AgentDialogOption.submitKey }
    private var on: Bool { option.boxed ? option.checked == true : option.selected }
    private var solid: Bool { option.fills(listed: listed) }
    /// A text box with nothing in it yet.
    private var blank: Bool { option.input && meaning.isEmpty }
    private var shape: UnevenRoundedRectangle {
        let end = joined ? 0 : AskOptionTone.corner
        return UnevenRoundedRectangle(topLeadingRadius: AskOptionTone.corner, bottomLeadingRadius: AskOptionTone.corner,
                                      bottomTrailingRadius: end, topTrailingRadius: end, style: .continuous)
    }

    var body: some View {
        let words = ConversationAsk.optionText(option)
        Button(action: onPick) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                keyCap
                VStack(alignment: .leading, spacing: 2) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(words.label)
                            .font(.subheadline.weight(solid ? .semibold : blank ? .regular : .medium))
                            .foregroundStyle(solid ? AskOptionTone.ink : blank ? Color.secondary : Color.primary)
                            .fixedSize(horizontal: false, vertical: true)
                        if words.recommended {
                            Text("Recommended")
                                .font(.caption2.weight(.medium))
                                .foregroundStyle(solid ? AskOptionTone.ink : Color.green)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 2)
                                .background(solid ? AskOptionTone.ink.opacity(0.15) : Color.green.opacity(0.14), in: Capsule())
                        }
                        if option.chosen {
                            Image(systemName: "checkmark")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(solid ? AskOptionTone.ink : Color.green)
                                .accessibilityHidden(true)
                        }
                    }
                    if !meaning.isEmpty {
                        Text(meaning)
                            .font(.caption)
                            .foregroundStyle(solid ? AskOptionTone.ink.opacity(0.75) : Color.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 4)
                if sending {
                    ProgressView().controlSize(.small).tint(solid ? AskOptionTone.ink : nil)
                } else if let checked = option.checked, !option.typed {
                    Image(systemName: checked ? "checkmark.square.fill" : "square")
                        .font(.body)
                        .foregroundStyle(checked ? Color.orange : Color.secondary)
                } else if option.typed {
                    Image(systemName: writesHere && option.input ? "pencil.line" : "apple.terminal")
                        .font(.footnote)
                        .foregroundStyle(solid ? AskOptionTone.ink : Color.secondary)
                } else if listed && option.selected && !submits {
                    Image(systemName: "arrow.turn.down.left")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 9)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .background(solid ? Color.orange : Color.primary.opacity(on ? 0.06 : 0.025), in: shape)
            .overlay {
                if !solid { shape.strokeBorder(on ? Color.orange.opacity(0.55) : Color.primary.opacity(0.12)) }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .opacity(dimmed ? 0.5 : 1)
        .accessibilityLabel(submits ? words.label : "Option \(option.key): \(words.label)")
        .accessibilityValue(spoken(recommended: words.recommended))
        .accessibilityHint(hint)
    }

    /// What VoiceOver says after its words: how it stands and what it means.
    func spoken(recommended: Bool) -> String {
        [option.boxed ? (option.checked == true ? "Ticked" : "Not ticked") : "",
         meaning,
         recommended ? "Recommended" : "",
         option.chosen ? "Your answer" : "",
         option.selected ? "Highlighted" : ""]
            .filter { !$0.isEmpty }.joined(separator: ", ")
    }

    /// The number that picks an option, plain unless `on`.
    private var keyCap: some View {
        Text(submits ? "⇥" : option.key)
            .font(.caption.weight(.semibold))
            .monospacedDigit()
            .foregroundStyle(solid ? AskOptionTone.ink : on ? Color.orange : Color.secondary)
            .frame(minWidth: 20, minHeight: 20)
            .background(solid ? AskOptionTone.ink.opacity(0.15) : on ? Color.orange.opacity(0.2) : Color.primary.opacity(0.09),
                        in: RoundedRectangle(cornerRadius: 5, style: .continuous))
    }
}
