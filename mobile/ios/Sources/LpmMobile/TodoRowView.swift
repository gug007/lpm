import SwiftUI

/// How long ago, the way the desktop's list says it: "now", "5m", "3h", "2d", "1w".
func todoAge(_ millis: Double, now: Date = Date()) -> String {
    let secs = max(0, Int(now.timeIntervalSince1970 - millis / 1000))
    if secs < 60 { return "now" }
    if secs < 3_600 { return "\(secs / 60)m" }
    if secs < 86_400 { return "\(secs / 3_600)h" }
    if secs < 7 * 86_400 { return "\(secs / 86_400)d" }
    return "\(secs / (7 * 86_400))w"
}

/// How long ago one was done. Past a week the days themselves, as "1w" hides which
/// of two weeks it was.
func todoDoneAge(_ millis: Double, now: Date = Date()) -> String {
    let days = Int((now.timeIntervalSince1970 - millis / 1000) / 86_400)
    return days < 7 ? todoAge(millis, now: now) : "\(days)d"
}

/// One to-do in the list: its box, its title, its project, how it stands, and
/// Run while it waits in a project.
struct TodoRowView: View {
    let todo: TodoItem
    /// The project's name for its tag; nil leaves the tag out (one project's list).
    let projectLabel: String?
    let agentLabel: (String) -> String
    /// It runs, and its agent waits for an answer.
    var asks = false
    let onTick: () -> Void
    let onRun: () -> Void

    private var done: Bool { todo.status == .done }

    var body: some View {
        HStack(spacing: 12) {
            mark
            VStack(alignment: .leading, spacing: 3) {
                Text(todo.title)
                    .lineLimit(1)
                    .strikethrough(done)
                    .foregroundStyle(done ? .secondary : .primary)
                HStack(spacing: 6) {
                    if let projectLabel {
                        Text(projectLabel)
                            .font(.caption)
                            .lineLimit(1)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(todo.project.isEmpty ? Color.clear : Color(.tertiarySystemFill),
                                        in: RoundedRectangle(cornerRadius: 5))
                            .overlay {
                                if todo.project.isEmpty {
                                    RoundedRectangle(cornerRadius: 5)
                                        .strokeBorder(Color.secondary.opacity(0.5), style: StrokeStyle(lineWidth: 1, dash: [3]))
                                }
                            }
                    }
                    standing
                        .font(.footnote)
                        .fontWeight(asks ? .semibold : nil)
                        .foregroundStyle(asks ? AgentState.needsYou.tint
                                            : todo.status == .review ? todo.ended.tint : .secondary)
                        .lineLimit(1)
                        .layoutPriority(1)
                }
            }
            Spacer(minLength: 8)
            if todo.status == .todo && !todo.project.isEmpty {
                Button(action: onRun) {
                    Image(systemName: "play.fill")
                        .font(.system(size: 12, weight: .semibold))
                        .frame(width: 32, height: 32)
                        .background(Circle().fill(Color(.tertiarySystemFill)))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Run")
            }
        }
        .contentShape(Rectangle())
    }

    @ViewBuilder private var mark: some View {
        if asks {
            Image(systemName: "bell.fill")
                .font(.system(size: 17))
                .foregroundStyle(AgentState.needsYou.tint)
                .frame(width: 22, height: 22)
                .accessibilityHidden(true)
        } else if todo.status == .running {
            ProgressView()
                .frame(width: 22, height: 22)
                .accessibilityLabel("Running")
        } else {
            Button(action: onTick) {
                Image(systemName: markSymbol)
                    .font(.system(size: 20))
                    .foregroundStyle(todo.status == .review ? todo.ended.tint : .secondary)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(done ? "Not Done" : "Mark Done")
        }
    }

    private var markSymbol: String {
        switch todo.status {
        case .done: "checkmark.square.fill"
        case .review: "square.inset.filled"
        default: "square"
        }
    }

    @ViewBuilder private var standing: some View {
        if let day = TodoDay.mark(todo) {
            HStack(spacing: 4) {
                Image(systemName: "calendar").imageScale(.small)
                Text(day.text)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(day.spoken)
        } else {
            Text(meta)
        }
    }

    private var meta: String {
        switch todo.status {
        case .review: "\(agentLabel(todo.agent)) \(todo.ended.said)"
        case .running: asks ? "\(agentLabel(todo.agent)) needs you" : "\(agentLabel(todo.agent)) · \(todoAge(todo.runAt))"
        case .done: todoDoneAge(todo.doneAt)
        case .todo: todo.waitingTab == nil ? todoAge(todo.createdAt) : "Waiting in a tab"
        }
    }
}
