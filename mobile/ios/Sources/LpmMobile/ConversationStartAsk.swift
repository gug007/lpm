import SwiftUI

/// A chat with nothing in it yet: the question the agent asks before it starts,
/// such as whether to trust the folder, which comes before the hooks that would
/// report it waiting — or that there's nothing here yet. Read only while it's
/// shown (the desktop's ConversationStart).
struct ConversationStartAsk: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let ready: Bool
    let onShowTerminal: () -> Void

    var body: some View {
        Group {
            if let read = model.agentDialogs.startRead(terminal: source.terminal), let dialog = read.dialog {
                let name = providerMeta(model.conversationProvider(source)).short
                GeometryReader { space in
                    ScrollView {
                        AgentAskCard(read: read, dialog: dialog, agent: name, open: onShowTerminal,
                                     header: AnyView(ConversationAskHeader(agent: name, asking: true, since: nil,
                                                                           open: onShowTerminal)),
                                     clampDetails: false)
                            .padding(16)
                            .frame(maxWidth: 680)
                            .frame(maxWidth: .infinity, minHeight: space.size.height)
                    }
                    .scrollBounceBehavior(.basedOnSize)
                }
            } else {
                ContentUnavailableView("No Conversation Yet", systemImage: "text.bubble",
                                       description: Text("What you ask and what the agent answers shows up here."))
            }
        }
        .task(id: "\(source.terminal)|\(ready)") {
            guard ready else { return }
            await model.agentDialogs.followStart(project: source.project, terminal: source.terminal)
        }
    }
}
