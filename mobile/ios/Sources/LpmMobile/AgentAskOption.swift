import SwiftUI

extension AgentDialogOption {
    /// What an answer means, under its label in a conversation: the agent's description, or
    /// for one that isn't a plain pick, what picking it does.
    func meaning(writesHere: Bool) -> String {
        guard typed, description.isEmpty else { return description }
        guard writesHere else { return "Type it in the terminal" }
        if input, let text, !text.isEmpty { return "“\(text)”" }
        if input { return approves ? "Write what should change" : "Type your own answer" }
        return chat ? "Close the question and reply in a message" : "Type it in the terminal"
    }
}

/// One answer of an agent's question, as its card draws it: the key that picks it, its
/// words, and in a pick-many question its box.
struct AgentAskOption: View {
    let option: AgentDialogOption
    /// It's on a conversation's card rather than the project list's.
    var inConversation = true
    /// What picking it means, under its words.
    var meaning = ""
    let hint: String
    var typedSymbol = "pencil.line"
    var sending = false
    /// Another answer is on its way.
    var dimmed = false
    let onPick: () -> Void

    private var submits: Bool { option.key == AgentDialogOption.submitKey }
    /// The answer Enter would pick carries the card's amber, or in a pick-many
    /// question the ticked ones, as the desktop's card rings them.
    private var on: Bool { inConversation && (option.boxed ? option.checked == true : option.selected) }

    var body: some View {
        let words = inConversation ? ConversationAsk.optionText(option) : (label: option.label, recommended: false)
        Button(action: onPick) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                keyCap
                VStack(alignment: .leading, spacing: 2) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(words.label)
                            .font(inConversation ? .subheadline.weight(.medium) : .subheadline)
                            .foregroundStyle(.primary)
                            .fixedSize(horizontal: false, vertical: true)
                        if words.recommended {
                            Text("Recommended")
                                .font(.caption2.weight(.medium))
                                .foregroundStyle(.green)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 2)
                                .background(Color.green.opacity(0.14), in: Capsule())
                        }
                        if inConversation && option.chosen {
                            Image(systemName: "checkmark")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.green)
                                .accessibilityHidden(true)
                        }
                    }
                    if !meaning.isEmpty {
                        Text(meaning)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 4)
                if sending {
                    ProgressView().controlSize(.small)
                } else if let checked = option.checked, !option.typed {
                    Image(systemName: checked ? "checkmark.square.fill" : "square")
                        .font(.body)
                        .foregroundStyle(checked ? Color.orange : Color.secondary)
                } else if option.typed {
                    Image(systemName: typedSymbol)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                } else if inConversation && option.selected && !submits {
                    Image(systemName: "arrow.turn.down.left")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 9)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .background(inConversation ? Color.primary.opacity(on ? 0.06 : 0.025)
                            : Color(.secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .overlay {
                if inConversation {
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(on ? Color.orange.opacity(0.55) : Color.primary.opacity(0.12))
                }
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
         inConversation && option.chosen ? "Your answer" : "",
         inConversation && option.selected ? "Highlighted" : ""]
            .filter { !$0.isEmpty }.joined(separator: ", ")
    }

    /// The number that picks an option: in the sidebar's amber, or in a conversation
    /// plain unless `on`, as the desktop card draws it.
    @ViewBuilder
    private var keyCap: some View {
        let key = submits ? "⇥" : option.key
        if inConversation {
            Text(key)
                .font(.caption.weight(.semibold))
                .monospacedDigit()
                .foregroundStyle(on ? Color.orange : Color.secondary)
                .frame(minWidth: 20, minHeight: 20)
                .background(on ? Color.orange.opacity(0.2) : Color.primary.opacity(0.09),
                            in: RoundedRectangle(cornerRadius: 5, style: .continuous))
        } else {
            Text(key)
                .font(.caption.weight(.semibold))
                .monospacedDigit()
                .foregroundStyle(.orange)
                .frame(minWidth: 22, minHeight: 22)
                .background(Color.orange.opacity(0.15), in: Circle())
        }
    }
}
