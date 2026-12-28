import SwiftUI

/// Under an agent waiting on a choice: what it asks, read off its terminal, with
/// the agent's own options to answer from the list — the desktop sidebar's card
/// (SidebarAgentAsk.tsx), in its amber.
///
/// In a conversation the card shows the step the agent waits on whole, as the
/// desktop's ConversationAsk does: `title` says what it wants, `counts` what its
/// edit adds and removes, and `step` draws its command or diff in place of the
/// dialog's details, with what Claude says about it under the step (`remarks`). Its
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
    /// What the agent says the command it wants to run is for, under the title.
    var purpose: String? = nil
    var counts: (added: Int, removed: Int)? = nil
    var step: AnyView? = nil
    /// Lines of the step its parts fold away.
    var stepFolded = 0
    /// After an option is sent on its way.
    var onPicked: ((AgentDialogOption) -> Void)? = nil
    /// After a form's Cancel is sent on its way.
    var onCancel: (() -> Void)? = nil
    /// Moves the writing of a text box's answer to the message box; false when no
    /// box is there to take it, and the card's own field opens instead.
    var answerInComposer: ((AgentDialogOption) -> Bool)? = nil
    @State private var noting = false
    @State private var saysCutOff = false
    /// The text box whose field was opened, and its question.
    @State private var opened: (question: String, key: String)?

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
            if !inConversation, let step = dialog.step { AgentAskStep(step: step) }
            if saysCutOff, let cutOff = dialog.cutOff { ConversationAskFolded(cutOff: cutOff) }
            let heading = title ?? dialog.question
            if !heading.isEmpty {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(heading)
                        .font(.subheadline.weight(.semibold))
                        .fixedSize(horizontal: false, vertical: true)
                    if let counts {
                        DiffStat(added: counts.added, removed: counts.removed)
                            .font(.caption)
                            .monospacedDigit()
                    }
                }
            }
            if let purpose {
                Text(purpose)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, -6)
            }
            let about = dialog.about
            if let step {
                AskCardSubject(folded: stepFolded) { step }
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
            } else if !about.what.isEmpty {
                AskCardSubject(spacing: 6) {
                    if !about.why.isEmpty {
                        Text(about.why.joined(separator: "\n")).foregroundStyle(.secondary)
                    }
                    Text(about.what.joined(separator: "\n"))
                }
                .font(.footnote.monospaced())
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
            let writing = opened?.question == dialog.question ? opened?.key : drafted?.key
            if writesHere, let box = (dialog.options + amends).first(where: { $0.input && $0.key == writing }) {
                AgentAskInput(agent: agent, option: box, sending: picking == box.key, text: draft(box),
                              focuses: opened != nil) { text, approve in
                    write(box, text, approve: approve)
                } onClose: {
                    close(box)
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
            if formOn, dialog.asksQuestion {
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
        .onChange(of: dialog.id) { _, _ in noting = false }
        .waitsForRoom(dialog, shows: $saysCutOff)
    }

    private func act(_ action: AgentDialogFormAction) {
        store.act(action, on: read)
        if action == .cancel { onCancel?() }
    }

    /// A text box is written in the message box below, or else opens its field;
    /// any other answer is sent, Submit with the own choice written and not added yet. On an
    /// older Mac a typed one is then answered in the tab, as is "Chat about this" from the
    /// project list.
    private func pick(_ option: AgentDialogOption) {
        if writesHere, option.input {
            opened = answerInComposer?(option) == true ? nil : (dialog.question, option.key)
            return
        }
        if option.key == AgentDialogOption.submitKey {
            switch ownChoice {
            case .held: return
            case .none: store.pick(option, of: read)
            case .words(let own): store.pick(option, of: read, adding: own)
            }
            return
        }
        putAway(option)
        store.pick(option, of: read)
        if option.typed, !(writesHere && option.chat && inConversation) {
            open()
        } else {
            onPicked?(option)
        }
    }

    private func write(_ option: AgentDialogOption, _ text: String, approve: Bool) {
        store.write(option, text: text, approve: approve, of: read) {
            close(option)
            onPicked?(option)
        }
    }

    /// The text box a half-written answer waits in.
    private var drafted: AgentDialogOption? { store.drafts.drafted(in: dialog, of: read.terminalId) }

    /// What's written in `box`'s field so far, which starts from what the terminal's holds.
    private func draft(_ box: AgentDialogOption) -> Binding<String> {
        Binding {
            store.drafts.text(box, of: dialog, in: read.terminalId) ?? box.text ?? ""
        } set: {
            store.drafts.keep($0, for: box, of: dialog, in: read.terminalId)
        }
    }

    private func close(_ box: AgentDialogOption) {
        opened = nil
        store.drafts.keep(nil, for: box, of: dialog, in: read.terminalId)
    }

    /// The own choice of a pick-many question written and not added yet, here or in the message box.
    private var ownChoice: BoxedWords {
        if let own = drafted, own.checked != nil, let text = store.drafts.text(own, of: dialog, in: read.terminalId) {
            // Its field says so.
            if AskWords.isTooLong(text) { return .held }
            return .words(AskWords(option: own, text: text, done: { close(own) }))
        }
        return store.answers.ownChoice(of: dialog, in: read.terminalId)
    }

    /// Words not sent yet go with a box ticked beside them, and not with another answer.
    private func putAway(_ option: AgentDialogOption) {
        guard !option.toggles else { return }
        if let own = drafted { close(own) }
        opened = nil
        if store.answers.writing(dialog, in: read.terminalId) != nil { store.answers.clear(read.terminalId) }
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
        let submits = option.key == AgentDialogOption.submitKey
        let sending = !option.toggles && (picking == option.key || (submits && ticks?.submits == true))
        let follows = ticks?.open == true && (option.boxed || submits)
        return AgentAskOption(option: marking(option, inBox: inBox), inConversation: inConversation,
                              meaning: meaning(option), hint: hint(option), typedSymbol: typedSymbol(option),
                              sending: sending, dimmed: busy && !sending && ticks?.open != true) { pick(option) }
            .disabled((busy || acting) && !follows)
    }

    /// The text box the message box writes for stands as the one picked, outside a
    /// pick-many question, and a box shows the tick on its way to the Mac.
    private func marking(_ option: AgentDialogOption, inBox: String?) -> AgentDialogOption {
        var marked = option
        if let ticks { marked.checked = ticks.shown(option) }
        if let inBox, option.checked == nil { marked.selected = option.key == inBox }
        return marked
    }
}
