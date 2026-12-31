import SwiftUI

/// The model and level a chat's agent runs on, a submenu of the ⋯ menu under its Mode,
/// and the ones a pick there switches it to, as the desktop's model menu lists them.
struct ConversationModelMenu: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let running: ChatModel

    private var ready: Bool { model.demoMode || model.link.isReady }
    private var switching: Bool { model.chatModels.switching.contains(source.terminal) }
    private var state: AgentState? { model.agentRow(terminal: source.terminal, project: source.project)?.state }

    var body: some View {
        Menu {
            Section("Model") {
                ForEach(running.models, content: modelRow)
                if !running.more.isEmpty {
                    Menu("More models") { ForEach(running.more, content: modelRow) }
                }
            }
            if !running.efforts.isEmpty {
                Section("Level") {
                    ForEach(running.efforts) { level in
                        row(level, on: level.value == running.effort) {
                            model.pickChatModel(source, effort: level.value)
                        }
                    }
                }
            }
            if running.cli == "codex" {
                Section { Text("Codex saves this as your default for new sessions too.") }
            }
        } label: {
            Label("Model", systemImage: "cpu")
            Text(switching ? "Switching…" : running.summary)
        }
        .disabled(switching || !ready || !running.canSwitch(while: state))
    }

    private func modelRow(_ option: ChatModelOption) -> some View {
        row(option, on: option.value == running.model) {
            model.pickChatModel(source, model: option.value)
        }
    }

    private func row(_ option: ChatModelOption, on: Bool, pick: @escaping () -> Void) -> some View {
        Toggle(option.label, isOn: Binding(get: { on }, set: { _ in pick() }))
    }
}

extension View {
    /// Keeps what the chat of `source` runs on current while it shows.
    func followsChatModel(_ source: AnswerSource?) -> some View {
        modifier(ChatModelFollowing(source: source))
    }
}

private struct ChatModelFollowing: ViewModifier {
    @Environment(AppModel.self) private var model
    let source: AnswerSource?

    private struct Look: Equatable {
        let source: AnswerSource?
        let ready: Bool
        let state: AgentState?
    }

    private var look: Look {
        Look(source: source, ready: model.demoMode || model.link.isReady,
             state: source.flatMap { model.agentRow(terminal: $0.terminal, project: $0.project)?.state })
    }

    func body(content: Content) -> some View {
        content.task(id: look) {
            guard let source, look.ready else { return }
            await model.lookAtChatModel(source)
        }
    }
}
