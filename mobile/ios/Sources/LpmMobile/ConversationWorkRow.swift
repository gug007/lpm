import SwiftUI

/// A finished turn's work behind one line, "Worked 4m 12s" and then what it came
/// to a part a kind, each with its icon and spaced apart: "1 agent", "read 3",
/// "edited 5", "ran 2". It opens to its rows below it. The compact chat draws the
/// line as a plain one, as it does steps.
struct ConversationWorkRow: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @AppStorage(ConversationDensity.storageKey) private var density = ConversationDensity.standard
    let id: String
    let work: ConversationWork
    let live: Bool
    let actions: ConversationRowActions

    private var expanded: Bool { actions.opened.wrappedValue.contains(id) }
    private var compact: Bool { density == .compact }
    private var worked: String {
        work.worked.map { "Worked \(formatDuration(Int($0.rounded())))" } ?? "Worked"
    }
    /// Parts are set apart by an em space, and kept whole with no-break spaces, so the
    /// line wraps between parts and never inside one.
    private var line: Text {
        var line = Text(worked).foregroundStyle(.secondary)
        for part in work.parts {
            let text = part.text.replacingOccurrences(of: " ", with: "\u{00A0}")
            line = line + Text("\u{2003}")
                + Text(Image(systemName: part.kind.icon)).foregroundStyle(.tertiary)
                + Text("\u{00A0}\(text)").foregroundStyle(.tertiary)
        }
        if let fixed = work.fixedLabel { line = line + Text("\u{2003}\(fixed)").foregroundStyle(.tertiary) }
        guard let failed = work.failedLabel else { return line }
        return line + Text("\u{2003}") + Text(failed).foregroundStyle(.red)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Button(action: toggle) {
                HStack(alignment: .firstTextBaseline, spacing: 7) {
                    ConversationMark(state: work.failed.isEmpty ? .done : .failed, running: false)
                    // Two lines on a phone, where one would hide most of what the work did.
                    line
                        .font(.subheadline)
                        .lineLimit(typeSize.isAccessibilitySize ? 4 : 2)
                    Spacer(minLength: 4)
                    ConversationChevron(expanded: expanded)
                }
                .frame(minHeight: 24)
                .padding(.horizontal, compact ? 0 : 10)
                .padding(.vertical, compact ? 3 : 7)
                .background(compact ? Color.clear : Color.primary.opacity(0.05),
                            in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(([worked] + work.parts.map(\.text) + [work.fixedLabel, work.failedLabel].compactMap { $0 })
                .joined(separator: ", "))
            .accessibilityValue(expanded ? "Expanded" : "Collapsed")
            if expanded {
                VStack(alignment: .leading, spacing: conversationRowGap) {
                    ForEach(Array(work.rows.enumerated()), id: \.element.id) { index, row in
                        ConversationRowView(row: row, live: live, actions: actions).equatable()
                            .spaced(spaceAbove(index > 0 ? work.rows[index - 1] : nil, row, compact: compact))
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
