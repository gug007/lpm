import SwiftUI

/// One to-do: a green check and struck through once done, a blue dot and bold
/// while the agent is on it, a hollow ring until then.
struct ConversationTodoLine: View {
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
