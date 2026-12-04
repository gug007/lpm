import SwiftUI

/// The question a waiting agent asks, with the step it waits on shown whole — its
/// command, or the diff of its edit — so approving it is approving what it does:
/// the desktop's ConversationAsk. Saying no, or ending a form of questions,
/// focuses the composer, for what to do instead.
struct ConversationAskCard: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let agent: ProjectAgentRow
    let read: AgentDialogRead
    let dialog: AgentDialog
    let step: ConversationItem?
    let open: () -> Void
    let onFocusComposer: () -> Void

    var body: some View {
        let tool = step?.tool
        let title = ConversationAsk.title(agent: providerMeta(agent.provider).short, tool: tool)
        let loaded = loadedParts
        let parts = loaded.filter { !(title != nil && $0.label == "File") }
        let ext = ((tool?.path ?? "") as NSString).pathExtension
        let name = providerMeta(agent.provider).short
        AgentAskCard(read: read, dialog: dialog, open: open,
                     header: AnyView(ConversationAskHeader(agent: name, asking: true, since: agent.since, open: open)),
                     title: title,
                     counts: ConversationAsk.counts(loaded), clampDetails: false,
                     step: parts.isEmpty ? nil : AnyView(
                        VStack(alignment: .leading, spacing: 8) {
                            ForEach(Array(parts.enumerated()), id: \.offset) { _, part in
                                ConversationPartView(part: part, ext: ext)
                            }
                        }),
                     onPicked: { option in
                         guard !option.typed, dialog.ends(option) else { return }
                         if dialog.tabs != nil || option.label.range(of: #"^(?:no|deny)\b"#,
                                                                     options: [.regularExpression, .caseInsensitive]) != nil {
                             onFocusComposer()
                         }
                     },
                     onCancel: onFocusComposer)
            .task(id: "\(step?.id ?? "")|\(tool?.state.rawValue ?? "")") {
                if let step { await model.conversations.loadDetail(source, step) }
            }
    }

    private var loadedParts: [ConversationPart] {
        guard let step, case .parts(let parts)? = model.conversations.detail(source, step) else { return [] }
        return parts
    }
}
