import SwiftUI

extension TodoItem.End {
    /// After the agent's name, in a row.
    var said: String {
        switch self {
        case .finished: "finished"
        case .stopped: "stopped"
        case .error: "hit a problem"
        }
    }

    var tint: Color {
        switch self {
        case .finished: .accentColor
        case .stopped: .orange
        case .error: .red
        }
    }
}

/// "6 min", "1h 5m": how long an agent was at a to-do. Empty when nobody knows.
func todoRanFor(_ millis: Double) -> String {
    guard millis > 0 else { return "" }
    let mins = max(1, Int((millis / 60_000).rounded()))
    if mins < 60 { return "\(mins) min" }
    return mins % 60 == 0 ? "\(mins / 60)h" : "\(mins / 60)h \(mins % 60)m"
}

/// What an agent did with a to-do: how its run ended, or which one did it, and when.
/// The top of the desktop's TodoResultCard and TodoDoneCard.
struct TodoRunLine: View {
    let todo: TodoItem

    private var done: Bool { todo.status == .done }

    private var when: String {
        let at = todo.endedAt > 0 ? todo.endedAt : todo.updatedAt
        return [todoAge(at), todoRanFor(todo.workedMs)].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: icon)
                .foregroundStyle(done || todo.ended == .finished ? .green : todo.ended.tint)
                .accessibilityHidden(true)
            Text("\(providerMeta(todo.agent).short) \(words)")
                .foregroundStyle(done || todo.ended == .finished ? .primary : todo.ended.tint)
            Spacer(minLength: 8)
            Text(when)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .font(.subheadline)
        .accessibilityElement(children: .combine)
    }

    private var words: String {
        if done { return "did it" }
        return todo.ended == .stopped ? "was stopped" : todo.ended.said
    }

    private var icon: String {
        if done { return "checkmark" }
        switch todo.ended {
        case .finished: return "checkmark.circle.fill"
        case .stopped: return "stop.circle.fill"
        case .error: return "exclamationmark.triangle.fill"
        }
    }
}
