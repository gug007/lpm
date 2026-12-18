import SwiftUI

/// The mode a chat's agent is in, a submenu of the ⋯ menu, and the ones a pick there
/// switches it to. The Mac switches Claude on its own screen, so it's shown as it was
/// until that says so.
struct ConversationModeMenu: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let mode: ConversationMode

    private var ready: Bool { model.demoMode || model.link.isReady }
    private var switching: Bool { model.conversations.switchingMode.contains(source.key) }

    var body: some View {
        Menu {
            ForEach(mode.choices) { choice in
                Button { pick(choice) } label: {
                    Label(choice.label, systemImage: choice == mode.now ? "checkmark" : choice.symbol)
                }
            }
        } label: {
            Label("Mode", systemImage: mode.now.symbol)
            Text(switching ? "Switching…" : mode.now.label)
        }
        .disabled(switching || !ready || mode.choices.isEmpty)
    }

    private func pick(_ choice: AgentModeOption) {
        guard choice != mode.now else { return }
        Haptics.tap()
        let model = model
        Task {
            if let error = await model.conversations.setMode(source, choice.value) { model.actionError = error }
        }
    }
}
