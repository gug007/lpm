import SwiftUI

/// A finished turn's work behind one line, "Worked 4m 12s · 14 steps, edited 3
/// files", opening to its rows below it.
struct ConversationWorkRow: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    let id: String
    let work: ConversationWork
    let live: Bool
    let actions: ConversationRowActions

    private var expanded: Bool { actions.opened.wrappedValue.contains(id) }
    private var worked: String {
        work.worked.map { "Worked \(formatDuration(Int($0.rounded())))" } ?? "Worked"
    }
    private var label: String { workLabel(steps: work.steps, edited: work.edited, ran: work.ran) }
    private var line: Text {
        let muted = [label, work.fixedLabel].compactMap { $0 }.joined(separator: ", ")
        let line = Text(worked).foregroundStyle(.secondary) + Text(" · \(muted)").foregroundStyle(.tertiary)
        guard let failed = work.failedLabel else { return line }
        return line + Text(", ").foregroundStyle(.tertiary) + Text(failed).foregroundStyle(.red)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Button(action: toggle) {
                HStack(alignment: .firstTextBaseline, spacing: 7) {
                    ConversationMark(state: work.failed.isEmpty ? .done : .failed, running: false)
                    line
                        .font(.subheadline)
                        .lineLimit(typeSize.isAccessibilitySize ? 3 : 1)
                    Spacer(minLength: 4)
                    ConversationChevron(expanded: expanded)
                }
                .frame(minHeight: 24)
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel([worked, label, work.fixedLabel, work.failedLabel].compactMap { $0 }
                .joined(separator: ", "))
            .accessibilityValue(expanded ? "Expanded" : "Collapsed")
            if expanded {
                VStack(alignment: .leading, spacing: 14) {
                    ForEach(work.rows) { row in
                        ConversationRowView(row: row, live: live, actions: actions).equatable()
                    }
                }
                .padding(.leading, 12)
                .overlay(alignment: .leading) {
                    Rectangle().fill(Color.primary.opacity(0.09)).frame(width: 1).accessibilityHidden(true)
                }
                .padding(.leading, 6)
            } else if !work.failed.isEmpty {
                // A step still failed shows while the turn is shut, so a failure
                // never folds into a clean-looking turn.
                ConversationRowView(row: .steps(work.failed.map { .tool($0) }), live: live, actions: actions)
            }
        }
    }

    private func toggle() {
        if expanded { actions.opened.wrappedValue.remove(id) } else { actions.opened.wrappedValue.insert(id) }
    }
}
