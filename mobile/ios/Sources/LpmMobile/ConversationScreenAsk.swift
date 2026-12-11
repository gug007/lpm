import SwiftUI

/// The question an agent asks with no report that it waits: before it starts,
/// whether to trust the folder, in place of an empty chat (ConversationStartAsk), or
/// under a conversation whether to use the project's new MCP server.
/// AgentConversationView reads it off the screen (`AgentDialogStore.followStart`).
struct ConversationScreenAsk: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let onShowTerminal: () -> Void

    var body: some View {
        if let read = model.agentDialogs.startRead(terminal: source.terminal), let dialog = read.dialog {
            let name = providerMeta(model.conversationProvider(source)).short
            AgentAskCard(read: read, dialog: dialog, agent: name, open: onShowTerminal,
                         header: AnyView(ConversationAskHeader(agent: name, asking: true, since: nil,
                                                               open: onShowTerminal)),
                         clampDetails: false)
        }
    }
}
