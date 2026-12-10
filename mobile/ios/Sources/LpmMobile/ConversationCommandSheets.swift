import SwiftUI

/// What /rewind and /status sent from the composer open over a tab's chat, rather
/// than in the terminal under it: the desktop's ConversationCommands.tsx. A
/// prompt picked to go back to is asked about as "Rewind to Here" asks.
struct ConversationCommandSheets: ViewModifier {
    @Environment(AppModel.self) private var model
    let source: AnswerSource
    @Binding var rewinding: ConversationRewind.Plan?
    @State private var picking = false
    @State private var picked: String?
    @State private var reading = false

    func body(content: Content) -> some View {
        content
            .onChange(of: model.chatCommands.asked[source.terminal], initial: true) { _, asked in
                guard asked != nil else { return }
                switch model.chatCommands.take(source.terminal) {
                case .rewind: picking = true
                case .status: reading = true
                case nil: break
                }
            }
            // The question waits for the list to be gone: a dialog can't show over a
            // sheet on its way out.
            .sheet(isPresented: $picking, onDismiss: {
                guard let id = picked else { return }
                picked = nil
                guard let plan = ConversationRewind.plan(model.conversations.list(source.terminal).items, id: id) else { return }
                Task { rewinding = await model.withLpmFiles(plan) }
            }) {
                ConversationRewindPicker(source: source) { item in
                    picked = item.id
                    picking = false
                }
            }
            .sheet(isPresented: $reading) {
                ConversationStatusSheet(source: source)
            }
    }
}
