import SwiftUI

/// Under an agent waiting on a choice: what it asks, read off its terminal, with the
/// agent's own options to answer from there. One card in the conversation and, a little
/// smaller, under the agent in the project list, as the desktop's ConversationAsk and
/// SidebarAgentAskCard.
///
/// Its first line says what the agent wants, and in a conversation ends with how long it
/// has waited and the way to the terminal (`end`), after a form's tabs when it has them.
/// Under it, what a command is for or the folder a file is in, then the command or the
/// change itself, read off the screen (AskSummary), or in a conversation the step the
/// agent waits on whole (`step`), with what Claude says about it under it (`remarks`).
///
/// In a pick-many question each answer shows its box, and `submit` moves on. A form of
/// several questions has a tab for each and, in a conversation, the preview of the
/// highlighted answer, a note, and buttons for the terminal's keys; the answer a question
/// already has is ticked. From a Mac that writes answers (`agentDialogInput`), a text box
/// is written in a field here rather than in the tab, or in a conversation in the message
/// box below (`answerInComposer`), and "Chat about this" moves on to the reply. A
/// permission prompt's yes and no can also be answered there with words for the agent, by
/// the pen joined to them (`agentDialogAmend`).
struct AgentAskCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.askRoom) private var room
    let read: AgentDialogRead
    let dialog: AgentDialog
    /// The agent's short name, for what the card says it wants.
    let agent: String
    /// Opens the agent's tab: a typed option is answered there.
    let open: () -> Void
    /// Closes the first line, in a conversation.
    var end: ConversationAskEnd?
    var step: AskCardStep?
    var onOpenPath: ((String) -> Void)?
    /// After an option is sent on its way.
    var onPicked: ((AgentDialogOption) -> Void)?
    /// After a form's Cancel is sent on its way.
    var onCancel: (() -> Void)?
    /// Moves the writing of a text box's answer to the message box; false when no
    /// box is there to take it, and the card's own field opens instead.
    var answerInComposer: ((AgentDialogOption) -> Bool)?
    @State private var summaries = AskSummaryKept()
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
    private var inConversation: Bool { end != nil }
    /// The form's note and keys work here: in a conversation, on a Mac that reads them.
    private var formOn: Bool { inConversation && store.formAvailable }
    private var tabs: [AgentDialogTab]? { store.formAvailable ? dialog.tabs : nil }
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
        let summary = summaries.of(agent, dialog)
        let heading = step?.title ?? (summary.title.isEmpty ? "\(agent) is asking" : summary.title)
        // What the step says wins over the screen, which cuts a long one off.
        let shown = step?.content == nil ? nil : step
        AskCardLayout(spacing: inConversation ? 10 : 8, room: room.map { $0 - inset * 2 }) {
            if let tabs {
                HStack(alignment: .top, spacing: 8) {
                    ConversationAskTabs(tabs: tabs) { act(.tab($0)) }
                        .disabled(busy || acting)
                    end.padding(.top, 5)
                }
            } else if !inConversation, let step = dialog.step {
                AgentAskStep(step: step)
            }
            if saysCutOff, let cutOff = dialog.cutOff { ConversationAskFolded(cutOff: cutOff) }
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    HStack(alignment: .lastTextBaseline, spacing: 8) {
                        Text(heading)
                            .font(.subheadline.weight(.semibold))
                            .fixedSize(horizontal: false, vertical: true)
                        if let counts = shown == nil ? summary.counts : shown?.counts {
                            DiffStat(added: counts.added, removed: counts.removed)
                                .fixedSize()
                        }
                    }
                    Spacer(minLength: 0)
                    if tabs == nil { end }
                }
                if let purpose = summary.purpose {
                    Text(purpose)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if let path = step?.path ?? summary.path {
                    ConversationAskFile(path: path, project: read.project, opens: !summary.isNew,
                                        wraps: shown?.wraps ?? summary.code?.offersWrap ?? false,
                                        changedAt: step?.changedAt ?? { 0 },
                                        onOpenPath: onOpenPath)
                }
            }
            if let shown {
                AskCardSubject(folded: shown.folded) { shown.content }
            } else if !AgentAskAbout.isEmpty(summary) {
                AskCardSubject { AgentAskAbout(summary: summary) }
            }
            let remarks = shown == nil ? summary.remarks : dialog.remarks
            if !remarks.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(Array(remarks.enumerated()), id: \.offset) { _, remark in
                        Text(remark)
                    }
                }
                .font(.footnote)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
            }
            if let risk = (shown == nil ? summary.command : shown?.command).flatMap(CommandRisk.init) {
                CommandRiskLine(risk: risk)
            }
            let inBox = inBox
            let amends = amends
            ForEach(dialog.options.filter { !$0.chat }) { option in
                answer(option, inBox: inBox, note: amends.first { $0.key == option.key })
            }
            if inBox != nil {
                Text("Write it in the message box below.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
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
            if let chat = dialog.options.first(where: \.chat) {
                ConversationAskChat(option: chat, hint: hint(chat), sending: picking == chat.key) { pick(chat) }
                    .disabled(busy || acting)
                    .padding(.vertical, -4)
            }
            if formOn, dialog.asksQuestion {
                ConversationAskControls(dialog: dialog, onAct: act) { noting = true }
                    .disabled(busy || acting)
            }
            // A question asked before the agent starts has no wait to be reminded of.
            if !answered || ticks != nil, error == nil, !read.key.isEmpty {
                AgentRemindLater(read: read, question: heading)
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
        .background(Color.primary.opacity(0.04), in: RoundedRectangle(cornerRadius: corner, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: corner, style: .continuous)
                .strokeBorder(Color.orange.opacity(0.32))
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

    /// The text box whose field is open: the one opened, or the one words wait in.
    private var writing: String? { opened?.question == dialog.question ? opened?.key : drafted?.key }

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

    /// An answer, with the pen for its `note`, a permission prompt's words for the agent.
    @ViewBuilder
    private func answer(_ option: AgentDialogOption, inBox: String?, note: AgentDialogOption?) -> some View {
        if let note {
            HStack(spacing: -1) {
                optionButton(option, inBox: inBox, joined: true)
                ConversationAskPen(box: note, on: marking(option, inBox: inBox).fills(listed: dialog.listsOptions),
                                   writing: (inBox ?? writing) == note.key, hint: hint(note)) { pick(note) }
                    .disabled(busy || acting)
                    .opacity(busy ? 0.5 : 1)
            }
            .fixedSize(horizontal: false, vertical: true)
        } else {
            optionButton(option, inBox: inBox)
        }
    }

    private func optionButton(_ option: AgentDialogOption, inBox: String?, joined: Bool = false) -> some View {
        let submits = option.key == AgentDialogOption.submitKey
        let sending = !option.toggles && (picking == option.key || (submits && ticks?.submits == true))
        let follows = ticks?.open == true && (option.boxed || submits)
        return AgentAskOption(option: marking(option, inBox: inBox), listed: !submits && dialog.listsOptions,
                              joined: joined, writesHere: writesHere, hint: hint(option),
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
