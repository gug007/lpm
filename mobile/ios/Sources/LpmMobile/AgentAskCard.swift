import SwiftUI

/// Under an agent waiting on a choice: what it asks, read off its terminal, with
/// the agent's own options to answer from the list — the desktop sidebar's card
/// (SidebarAgentAsk.tsx), in its amber.
///
/// In a conversation the card shows the step the agent waits on whole, as the
/// desktop's ConversationAsk does: `title` says what it wants, `counts` what its
/// edit adds and removes, and `step` draws its command or diff in place of the
/// dialog's details, which otherwise show whole when `clampDetails` is off, with
/// what Claude says about it under the step (`remarks`). Its
/// `header` says who asks and for how long, over a plain card whose answers read as
/// the conversation words them (ConversationAsk.optionText). In a pick-many
/// question each answer shows its box, and `submit` moves on. A form of several
/// questions has a tab for each, the preview of the highlighted answer, a note,
/// and buttons for the terminal's keys; the answer a question already has is ticked,
/// and the one Enter would pick is ringed. From a Mac that writes answers
/// (`agentDialogInput`), a text box is written in a field here rather than in the
/// tab, or in a conversation in the message box below (`answerInComposer`), and
/// "Chat about this" moves on to the reply. A permission prompt's yes and no can
/// also be answered there with words for the agent (`agentDialogAmend`).
struct AgentAskCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.askRoom) private var room
    let read: AgentDialogRead
    let dialog: AgentDialog
    /// The agent's short name, for what a plan's box asks.
    let agent: String
    /// Opens the agent's tab: a typed option is answered there.
    let open: () -> Void
    var header: AnyView? = nil
    var title: String? = nil
    var counts: (added: Int, removed: Int)? = nil
    var clampDetails = true
    var step: AnyView? = nil
    /// After an option is sent on its way.
    var onPicked: ((AgentDialogOption) -> Void)? = nil
    /// After a form's Cancel is sent on its way.
    var onCancel: (() -> Void)? = nil
    /// Moves the writing of a text box's answer to the message box; false when no
    /// box is there to take it, and the card's own field opens instead.
    var answerInComposer: ((AgentDialogOption) -> Bool)? = nil
    /// Details shown in full; the rest stop at three lines. For a command prompt
    /// the last detail is the command itself.
    @State private var expanded: Set<Int> = []
    @State private var noting = false
    /// The text box whose field is open.
    @State private var writing: String?

    private var store: AgentDialogStore { model.agentDialogs }
    private var picking: String? { store.picking[read.terminalId] }
    private var answered: Bool { store.isAnswered(read) }
    private var error: String? { store.errors[read.terminalId] }
    private var busy: Bool { picking != nil || answered }
    private var acting: Bool { store.acting.contains(read.terminalId) }
    /// The boxes on their way to the Mac: the rest of the question stays live meanwhile.
    private var ticks: AgentAskTicks? { store.ticks[read.terminalId] }
    private var inConversation: Bool { header != nil }
    /// The form's tabs, note and keys work here: in a conversation, on a Mac that reads them.
    private var formOn: Bool { inConversation && store.formAvailable }
    /// Text boxes are written here and "Chat about this" picked: on a Mac that writes them.
    private var writesHere: Bool { store.inputAvailable }
    /// The text box whose answer the message box below is writing.
    private var inBox: String? { inConversation ? store.answers.writing(dialog, in: read.terminalId) : nil }
    private var composerTakes: Bool { answerInComposer != nil && store.answers.hasComposer(read.terminalId) }
    /// The boxes Tab opens on a permission prompt's yes and no, in a conversation.
    private var amends: [AgentDialogOption] { inConversation ? store.amendBoxes(dialog, agent: agent) : [] }
    private var corner: CGFloat { inConversation ? 14 : 12 }

    var body: some View {
        let inset: CGFloat = inConversation ? 12 : 10
        AskCardLayout(spacing: inConversation ? 10 : 8, room: room.map { $0 - inset * 2 }) {
            if let header { header }
            if formOn, let tabs = dialog.tabs {
                ConversationAskTabs(tabs: tabs) { act(.tab($0)) }
                    .disabled(busy || acting)
            }
            if dialog.folded > 0 { ConversationAskFolded(rows: dialog.folded) }
            let heading = title ?? dialog.question
            if !heading.isEmpty {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(heading)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(clampDetails ? 12 : nil)
                        .fixedSize(horizontal: false, vertical: true)
                    if let counts {
                        DiffStat(added: counts.added, removed: counts.removed)
                            .font(.caption)
                            .monospacedDigit()
                    }
                }
            }
            let details = clampDetails ? dialog.details : dialog.details + dialog.more
            if let step {
                AskCardSubject { step }
                if !dialog.remarks.isEmpty {
                    VStack(alignment: .leading, spacing: 2) {
                        ForEach(Array(dialog.remarks.enumerated()), id: \.offset) { _, remark in
                            Text(remark)
                        }
                    }
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
                }
            } else if !details.isEmpty {
                AskCardSubject(spacing: inConversation ? 10 : 8) {
                    ForEach(Array(details.enumerated()), id: \.offset) { index, detail in
                        Text(detail)
                            .font(.footnote.monospaced())
                            .foregroundStyle(.secondary)
                            .lineLimit(!clampDetails || expanded.contains(index) ? nil : 3)
                            .onTapGesture { expanded.formSymmetricDifference([index]) }
                    }
                }
            }
            let inBox = inBox
            ForEach(dialog.options) { option in
                optionButton(option, inBox: inBox)
            }
            let amends = amends
            if !amends.isEmpty {
                ConversationAskAmends(boxes: amends, hint: hint(amends[0]), onPick: pick)
                    .disabled(busy || acting)
            }
            if inBox != nil {
                Text("Write it in the message box below.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            if writesHere, let box = (dialog.options + amends).first(where: { $0.input && $0.key == writing }) {
                AgentAskInput(agent: agent, option: box, sending: picking == box.key) { text, approve in
                    write(box, text, approve: approve)
                } onClose: {
                    writing = nil
                }
                .id("\(dialog.question)\u{0}\(box.key)")
                .disabled(busy || acting)
            }
            if inConversation, let preview = dialog.preview {
                ConversationAskPreview(rows: preview)
            }
            if let submit = dialog.submit {
                optionButton(submit, inBox: nil)
            }
            if formOn, let note = dialog.note {
                ConversationAskNote(note: note, editing: $noting) { act(.note($0)) }
                    .id(noting)
                    .disabled(busy || acting)
            }
            if formOn, dialog.tabs != nil || dialog.preview != nil {
                ConversationAskControls(dialog: dialog, onAct: act) { noting = true }
                    .disabled(busy || acting)
            }
            // A question asked before the agent starts has no wait to be reminded of.
            if !answered || ticks != nil, error == nil, !read.key.isEmpty {
                AgentRemindLater(read: read, question: title ?? dialog.question)
            }
            if let error {
                Label(error, systemImage: "exclamationmark.circle")
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .fixedSize(horizontal: false, vertical: true)
            } else if answered, ticks == nil {
                Label("Sent", systemImage: "checkmark")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(inset)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(inConversation ? Color.primary.opacity(0.04) : Color.orange.opacity(0.08),
                    in: RoundedRectangle(cornerRadius: corner, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: corner, style: .continuous)
                .strokeBorder(Color.orange.opacity(inConversation ? 0.32 : 0.3))
        }
        .accessibilityElement(children: .contain)
        .onChange(of: dialog.id) { _, _ in
            expanded = []
            noting = false
        }
    }

    private func act(_ action: AgentDialogFormAction) {
        store.act(action, on: read)
        if action == .cancel { onCancel?() }
    }

    /// A text box is written in the message box below, or else opens its field;
    /// any other answer is sent. On an older Mac a typed one is then answered in
    /// the tab, as is "Chat about this" from the project list.
    private func pick(_ option: AgentDialogOption) {
        if writesHere, option.input {
            writing = answerInComposer?(option) == true ? nil : option.key
            return
        }
        writing = nil
        store.answers.clear(read.terminalId)
        store.pick(option, of: read)
        if option.typed, !(writesHere && option.chat && inConversation) {
            open()
        } else {
            onPicked?(option)
        }
    }

    private func write(_ option: AgentDialogOption, _ text: String, approve: Bool) {
        store.write(option, text: text, approve: approve, of: read) {
            writing = nil
            onPicked?(option)
        }
    }

    /// What an answer means, under its label: the agent's description, or for one
    /// that isn't a plain pick, what picking it does.
    private func meaning(_ option: AgentDialogOption) -> String {
        guard inConversation, option.typed, option.description.isEmpty else { return option.description }
        guard writesHere else { return "Type it in the terminal" }
        if option.input, let text = option.text, !text.isEmpty { return "“\(text)”" }
        if option.input { return option.approves ? "Write what should change" : "Type your own answer" }
        return option.chat ? "Close the question and reply in a message" : "Type it in the terminal"
    }

    private func typedSymbol(_ option: AgentDialogOption) -> String {
        if writesHere && option.input { return "pencil.line" }
        if writesHere && option.chat { return "message" }
        return inConversation ? "apple.terminal" : "keyboard"
    }

    private func hint(_ option: AgentDialogOption) -> String {
        if writesHere && option.input {
            return composerTakes ? "Writes the answer in the message box" : "Opens a field to write an answer"
        }
        if writesHere && option.chat {
            return inConversation ? "Closes the question to reply in a message" : "Closes the question and opens the tab"
        }
        if option.typed { return "Opens the tab to type an answer" }
        return option.toggles ? "Ticks or clears this answer" : "Sends this answer to the agent"
    }

    private func optionButton(_ option: AgentDialogOption, inBox: String?) -> some View {
        let words = inConversation ? ConversationAsk.optionText(option) : (label: option.label, recommended: false)
        let meaning = self.meaning(option)
        let option = marking(option, inBox: inBox)
        let submits = option.key == AgentDialogOption.submitKey
        let follows = ticks?.open == true && (option.boxed || submits)
        let sending = !option.toggles && (picking == option.key || (submits && ticks?.submits == true))
        // The answer Enter would pick carries the card's amber, or in a pick-many
        // question the ticked ones, as the desktop's card rings them.
        let on = inConversation && (option.boxed ? option.checked == true : option.selected)
        return Button {
            pick(option)
        } label: {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                keyCap(option.key, on: on)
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
                    Image(systemName: typedSymbol(option))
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
        .disabled((busy || acting) && !follows)
        .opacity(busy && !sending && ticks?.open != true ? 0.5 : 1)
        .accessibilityLabel(submits ? words.label : "Option \(option.key): \(words.label)")
        .accessibilityValue([option.boxed ? (option.checked == true ? "Ticked" : "Not ticked") : "",
                             words.recommended ? "Recommended" : "",
                             inConversation && option.chosen ? "Your answer" : "",
                             inConversation && option.selected ? "Highlighted" : ""]
                                .filter { !$0.isEmpty }.joined(separator: ", "))
        .accessibilityHint(hint(option))
    }

    /// The text box the message box writes for stands as the one picked, outside a
    /// pick-many question, and a box shows the tick on its way to the Mac.
    private func marking(_ option: AgentDialogOption, inBox: String?) -> AgentDialogOption {
        var marked = option
        if let ticks { marked.checked = ticks.shown(option) }
        if let inBox, option.checked == nil { marked.selected = option.key == inBox }
        return marked
    }

    /// The number that picks an option: in the sidebar's amber, or in a conversation
    /// plain unless `on`, as the desktop card draws it.
    @ViewBuilder
    private func keyCap(_ key: String, on: Bool) -> some View {
        let key = key == AgentDialogOption.submitKey ? "⇥" : key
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
