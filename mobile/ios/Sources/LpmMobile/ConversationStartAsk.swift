import SwiftUI

/// A chat with nothing in it yet: the question the agent asks before it starts,
/// such as whether to trust the folder, which comes before the hooks that would
/// report it waiting — or what it can start from (the desktop's
/// ConversationStart). AgentConversationView reads it while it's shown.
struct ConversationStartAsk: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let onShowTerminal: () -> Void
    var onSend: (String) -> Bool = { _ in false }
    var onOpenTerminal: ((TerminalInfo) -> Void)?

    var body: some View {
        if model.agentDialogs.startRead(terminal: source.terminal)?.dialog != nil {
            GeometryReader { space in
                ScrollView {
                    ConversationScreenAsk(source: source, onShowTerminal: onShowTerminal)
                        .padding(16)
                        .frame(maxWidth: 680)
                        .frame(maxWidth: .infinity, minHeight: space.size.height)
                }
                .scrollBounceBehavior(.basedOnSize)
            }
        } else {
            ConversationStartView(source: source, onSend: onSend, onOpenTerminal: onOpenTerminal)
        }
    }
}
