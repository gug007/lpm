import SwiftUI

/// The mode's place in the header: apart from the buttons after it, which act on the tab.
struct ConversationModeItem: ToolbarContent {
    let source: AnswerSource
    let mode: ConversationMode

    var body: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) { ConversationModeMenu(source: source, mode: mode) }
        if #available(iOS 26.0, *) {
            ToolbarSpacer(.fixed, placement: .topBarTrailing)
        }
    }
}

/// The mode a chat's agent is in, in its header, and the ones a tap switches it to. The
/// Mac switches Claude on its own screen, so it's shown as it was until that says so.
struct ConversationModeMenu: View {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    let mode: ConversationMode
    @State private var switching = false

    private var ready: Bool { model.demoMode || model.link.isReady }

    var body: some View {
        Menu {
            Section("Mode") {
                ForEach(mode.choices) { choice in
                    Button { pick(choice) } label: {
                        Label(choice.label, systemImage: choice == mode.now ? "checkmark" : choice.symbol)
                    }
                }
            }
        } label: {
            ZStack {
                Image(systemName: mode.now.symbol).opacity(switching ? 0 : 1)
                if switching { ProgressView().controlSize(.small) }
            }
        }
        .disabled(switching || !ready || mode.choices.isEmpty)
        .accessibilityLabel("Mode: \(mode.now.label)")
    }

    private func pick(_ choice: AgentModeOption) {
        guard choice != mode.now else { return }
        Haptics.tap()
        switching = true
        Task {
            if let error = await model.conversations.setMode(source, choice.value) { model.actionError = error }
            switching = false
        }
    }
}
