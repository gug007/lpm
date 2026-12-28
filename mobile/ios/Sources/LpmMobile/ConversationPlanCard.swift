import SwiftUI

/// An agent's to-do list: what's done, what it's on, and what's left. Once every
/// item is done the list has nothing left to tell, so it folds to its line. The one
/// under the turn in progress, `live`, stays short while it's long.
struct ConversationPlanCard: View {
    let todos: [ConversationTodo]
    var live = false
    @Environment(\.readerToggles) private var readerToggles
    @State private var expanded = false

    private var done: Int { todos.filter { $0.state == .done }.count }
    private var finished: Bool { !todos.isEmpty && done == todos.count }
    private var spoken: String { "Plan, \(done) of \(todos.count) done" }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if finished {
                Button {
                    readerToggles.flip($expanded)
                } label: {
                    HStack(alignment: .center, spacing: 6) {
                        line
                        ConversationChevron(expanded: expanded)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(spoken)
                .accessibilityValue(expanded ? "Expanded" : "Collapsed")
            } else {
                line
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(spoken)
                    .accessibilityAddTraits(.isHeader)
            }
            if live, !finished, todos.count > ShortPlan.from {
                ConversationPlanShort(todos: todos)
            } else if !finished || expanded {
                ForEach(Array(todos.enumerated()), id: \.offset) { _, todo in
                    ConversationTodoLine(todo: todo)
                }
            }
        }
        .padding(.vertical, 10)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }

    private var line: some View {
        HStack(alignment: .center, spacing: 6) {
            Image(systemName: "checklist")
                .foregroundStyle(.secondary)
            Text("Plan").fontWeight(.semibold)
            Text("\(done) of \(todos.count) done")
                .foregroundStyle(.tertiary)
                .monospacedDigit()
            Spacer(minLength: 8)
            Capsule()
                .fill(Color.primary.opacity(0.09))
                .frame(width: 60, height: 5)
                .overlay(alignment: .leading) {
                    Capsule()
                        .fill(Color.green)
                        .frame(width: todos.isEmpty ? 0 : 60 * CGFloat(done) / CGFloat(todos.count))
                }
        }
        .font(.subheadline)
    }
}
