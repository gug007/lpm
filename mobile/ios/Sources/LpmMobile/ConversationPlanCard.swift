import SwiftUI

/// An agent's to-do list: what's done, what it's on, and what's left. Once every
/// item is done the list has nothing left to tell, so it folds to its line.
struct ConversationPlanCard: View {
    let todos: [ConversationTodo]
    @State private var expanded = false

    private var done: Int { todos.filter { $0.state == .done }.count }
    private var finished: Bool { !todos.isEmpty && done == todos.count }
    private var spoken: String { "Plan, \(done) of \(todos.count) done" }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if finished {
                Button { expanded.toggle() } label: {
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
            if !finished || expanded {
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

/// One to-do: a green check and struck through once done, a blue dot and bold
/// while the agent is on it, a hollow ring until then.
private struct ConversationTodoLine: View {
    let todo: ConversationTodo

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(" ")
                .frame(width: 14)
                .overlay { marker }
            Text(todo.text)
                .fontWeight(todo.state == .active ? .semibold : .regular)
                .strikethrough(todo.state == .done)
                .foregroundStyle(todo.state == .done ? .tertiary : .primary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .font(.subheadline)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(todo.text)
        .accessibilityValue(state)
    }

    @ViewBuilder
    private var marker: some View {
        switch todo.state {
        case .done:
            Image(systemName: "checkmark")
                .font(.caption.weight(.bold))
                .foregroundStyle(.green)
        case .active:
            Circle().fill(Color.blue).frame(width: 7, height: 7)
        case .pending:
            Circle().strokeBorder(.tertiary, lineWidth: 1.5).frame(width: 9, height: 9)
        }
    }

    private var state: String {
        switch todo.state {
        case .done: return "Done"
        case .active: return "In progress"
        case .pending: return "To do"
        }
    }
}
