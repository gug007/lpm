import SwiftUI

/// The prompts sent from here that the conversation doesn't hold yet, under its entries.
struct ConversationSendingList: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let sending: [PendingPrompt]
    /// The agent, as their lines name it.
    let agent: String
    let links: ConversationPromptLinks
    /// Sends a prompt again; false when it couldn't go.
    let onSend: (String) -> Bool
    let onCompose: (String) -> Void
    let onShowTerminal: () -> Void

    var body: some View {
        let takes = sending.contains(where: \.waits) && model.canTakeBack(source)
        ForEach(sending) { prompt in
            ConversationPendingPrompt(prompt: prompt, agent: agent, links: links,
                                      takingBack: model.takeBacks.taking.contains(source.terminal),
                                      onRetry: { sendAgain(prompt) },
                                      onCloseAndSend: {
                                          model.input(source.terminal, "\u{1b}")
                                          sendAgain(prompt)
                                      },
                                      onEdit: {
                                          onCompose(prompt.text)
                                          dismiss(prompt)
                                      },
                                      onTakeBack: takes && prompt.waits && prompt.delivered
                                          ? { model.takeBack(prompt, source, edit: onCompose) } : nil,
                                      onShowTerminal: onShowTerminal,
                                      onDismiss: { dismiss(prompt) })
        }
    }

    private func sendAgain(_ prompt: PendingPrompt) {
        if onSend(prompt.text) { dismiss(prompt) }
    }

    private func dismiss(_ prompt: PendingPrompt) {
        model.conversations.dismissSending(source.terminal, prompt.id)
    }
}
