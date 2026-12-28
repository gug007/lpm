import SwiftUI

/// A long plan while the agent works through it: what's done on one line, what it's on,
/// the two after and how many are left. Opened, it stays whole for the turn, whichever
/// items are ticked off meanwhile. The desktop's ConversationPlanShort.
struct ConversationPlanShort: View {
    let todos: [ConversationTodo]
    @Environment(\.readerToggles) private var readerToggles
    @State private var whole = false

    var body: some View {
        let plan = ShortPlan(todos)
        if !whole, plan.done > 0 {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Image(systemName: "checkmark")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.green)
                    .frame(width: 14)
                    .accessibilityHidden(true)
                Text("\(plan.done) done")
                    .foregroundStyle(.tertiary)
                    .monospacedDigit()
            }
            .font(.subheadline)
        }
        ForEach(Array((whole ? todos : plan.next).enumerated()), id: \.offset) { _, todo in
            ConversationTodoLine(todo: todo)
        }
        Button(whole ? "Show Less" : plan.more(of: todos.count)) {
            readerToggles.flip($whole)
        }
        .font(.footnote.weight(.semibold))
        .buttonStyle(.borderless)
        .padding(.leading, 22)
    }
}
