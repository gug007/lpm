import SwiftUI

/// Whether a step or a thought under a view is open.
struct ConversationStepOpen: PreferenceKey {
    static let defaultValue = false
    static func reduce(value: inout Bool, nextValue: () -> Bool) { value = nextValue() || value }
}

/// A run of steps in the conversation's list: its lines, or one line for what it came
/// to once the agent has written past it in the turn it's on. A run with a step the
/// reader has open by then stays as it is, rather than shut on what they read.
struct ConversationStepsRow: View {
    let id: String
    let steps: [ConversationStep]
    let over: Bool
    let live: Bool
    var preview: String?
    let actions: ConversationRowActions
    @Environment(\.askedStep) private var asked
    @State private var reading = false

    var body: some View {
        if over && !reading {
            let calls = steps.flatMap(\.calls)
            ConversationWorkRow(id: id,
                                work: ConversationWork(turn: id, worked: nil, tally: calls[...], rows: [.steps(steps)]),
                                edits: ConversationEditsSum(calls.filter { $0.tool?.what == "edit" && $0.tool?.state == .done }),
                                waits: calls.contains { asked.waits($0, live: live) }, live: live, actions: actions)
        } else {
            ConversationStepsCard(steps: steps, live: live, preview: preview, actions: actions)
                .onPreferenceChange(ConversationStepOpen.self) { open in
                    if !over { reading = open }
                }
        }
    }
}
