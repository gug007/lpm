import SwiftUI

/// The question a plan waits on, under its full page, with the card's own answers. One
/// picked answers the agent and closes the page; what to change is written in the message
/// box. The desktop's ConversationProposalAnswers.
struct ConversationProposalAnswers: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    /// Closes the page, the message box then to write in when `writing`.
    let onClose: (_ writing: Bool) -> Void
    /// The answer on its way.
    @State private var picked: AgentDialogOption?

    static let changed = "The question changed on screen. Look again."

    private var store: AgentDialogStore { model.agentDialogs }

    var body: some View {
        if let (read, agent) = model.asked(terminal: source.terminal, project: source.project),
           let dialog = read.dialog, dialog.asksAboutPlan {
            let busy = store.picking[read.terminalId] != nil || store.isAnswered(read)
            VStack(alignment: .leading, spacing: 8) {
                Text(dialog.question)
                    .font(.subheadline.weight(.semibold))
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                ForEach(dialog.options) { option in
                    AgentAskOption(option: option.plain, meaning: option.meaning(writesHere: store.inputAvailable),
                                   hint: option.input ? "Writes the answer in the message box"
                                       : "Sends this answer to the agent",
                                   sending: picked?.key == option.key && busy,
                                   dimmed: busy && picked?.key != option.key) { pick(option, of: read, agent: agent) }
                        .disabled(busy)
                }
                if let error = store.errors[read.terminalId] {
                    Text(error.hasPrefix("The question changed") ? Self.changed : error)
                        .font(.footnote)
                        .foregroundStyle(.red)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .frame(maxWidth: 680, alignment: .leading)
            .frame(maxWidth: .infinity)
            .background(.bar)
            .overlay(alignment: .top) { Divider() }
            .onChange(of: store.picking[read.terminalId]) { _, on in
                guard on == nil, let picked, store.errors[read.terminalId] == nil else { return }
                onClose(picked.refuses)
            }
        }
    }

    private func pick(_ option: AgentDialogOption, of read: AgentDialogRead, agent: String) {
        if option.input {
            onClose(store.answers.start(option, of: read, agent: agent))
            return
        }
        picked = option
        store.answers.clear(read.terminalId)
        store.pick(option, of: read)
    }
}

extension AgentDialog {
    /// Whether it's the question a proposed plan waits on.
    var asksAboutPlan: Bool {
        options.contains(where: \.approves)
            || question.range(of: #"would you like to proceed\?\s*$"#, options: [.regularExpression, .caseInsensitive]) != nil
    }
}

private extension AgentDialogOption {
    /// Without the highlight, which Enter on a keyboard would pick.
    var plain: AgentDialogOption {
        var option = self
        option.selected = false
        return option
    }
}
