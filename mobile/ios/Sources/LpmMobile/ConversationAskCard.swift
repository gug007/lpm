import SwiftUI

/// The question a waiting agent asks, with the step it's about shown whole — its
/// command, or the diff of its edit — so approving it is approving what it does:
/// the desktop's ConversationAsk. Saying no, ending a form of questions, or
/// "Chat about this" focuses the composer, for what to do instead; a text box's
/// answer is written in it.
struct ConversationAskCard: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let agent: ProjectAgentRow
    let read: AgentDialogRead
    let dialog: AgentDialog
    let step: ConversationItem?
    let open: () -> Void
    let onOpenPath: (String) -> Void
    let onFocusComposer: () -> Void

    private var name: String { providerMeta(agent.provider).short }
    private var end: ConversationAskEnd {
        ConversationAskEnd(place: dialog.place, since: agent.since, open: open)
    }

    var body: some View {
        if let form = dialog.mcpForm {
            ConversationAskMcpForm(read: read, form: form, end: end)
                // Not the dialog's name, which a field's error changes: the next field would lose the keyboard.
                .id("\(read.ts)\u{0}\(form.server)\u{0}\(form.message)")
        } else {
            card
        }
    }

    private var card: some View {
        let tool = step?.tool
        let title = ConversationAsk.title(agent: name, tool: tool)
        let loaded = loadedParts
        let parts = loaded.enumerated().filter { !(title != nil && $0.element.label == "File") }
        let path = title == nil ? "" : tool?.path ?? ""
        let ext = ((tool?.path ?? "") as NSString).pathExtension
        let isCommand = { (part: ConversationPart) in tool?.what == "run" && part.style == .code }
        let content = parts.isEmpty ? nil : AnyView(
            VStack(alignment: .leading, spacing: 8) {
                ForEach(parts, id: \.offset) { index, part in
                    ConversationPartView(part: part, ext: ext,
                                         rest: step.map { model.conversations.rest(source, $0, index) },
                                         titled: title != nil && parts.count == 1,
                                         command: isCommand(part))
                }
            })
        return AgentAskCard(read: read, dialog: dialog, agent: name, open: open, end: end,
                     step: AskCardStep(title: title, path: path.isEmpty ? nil : path, content: content,
                                       counts: ConversationAsk.counts(loaded),
                                       folded: parts.reduce(0) { $0 + ConversationPartView.foldedAway($1.element) },
                                       wraps: parts.contains { $0.element.offersWrap },
                                       changedAt: { loaded.changedLine },
                                       command: parts.first { isCommand($0.element) }?.element.held),
                     onOpenPath: onOpenPath,
                     onPicked: { option in
                         guard dialog.ends(option) else { return }
                         if option.chat || dialog.tabs != nil || (!option.input && option.refuses) {
                             onFocusComposer()
                         }
                     },
                     onCancel: onFocusComposer,
                     answerInComposer: { option in
                         guard model.agentDialogs.answers.start(option, of: read, agent: name) else { return false }
                         onFocusComposer()
                         return true
                     })
            .task(id: "\(step?.id ?? "")|\(tool?.state.rawValue ?? "")") {
                if let step { await model.conversations.loadDetail(source, step) }
            }
    }

    private var loadedParts: [ConversationPart] {
        guard let step, case .parts(let parts)? = model.conversations.detail(source, step) else { return [] }
        return parts
    }
}
