import SwiftUI

/// A finished turn's work behind one line, "Worked 4m 12s" and then what it came
/// to a part a kind, each with its icon and spaced apart: "1 agent", "read 3",
/// "edited 5", "ran 2". It opens to its rows below it. The compact chat draws the
/// line as a plain one, as it does steps. Steps of a turn still going have no time to
/// say; theirs says the lines their edits came to.
struct ConversationWorkRow: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.detailedChat) private var detailed
    @AppStorage(ConversationDensity.storageKey) private var density = ConversationDensity.standard
    let id: String
    let work: ConversationWork
    var edits: ConversationEditsSum?
    let live: Bool
    let actions: ConversationRowActions

    private var expanded: Bool {
        detailed ? !actions.shut.wrappedValue.contains(id) : actions.opened.wrappedValue.contains(id)
    }
    private var compact: Bool { density == .compact }
    private var worked: String? {
        guard edits == nil else { return nil }
        return work.worked.map { "Worked \(formatDuration(Int($0.rounded())))" } ?? "Worked"
    }
    /// Parts are set apart by an em space, and kept whole with no-break spaces, so the
    /// line wraps between parts and never inside one.
    private var line: Text {
        var pieces: [Text] = []
        if let worked { pieces.append(Text(worked).foregroundStyle(.secondary)) }
        for part in work.parts {
            let text = part.text.replacingOccurrences(of: " ", with: "\u{00A0}")
            let piece = Text(Image(systemName: part.kind.icon)).foregroundStyle(.tertiary)
                + Text("\u{00A0}\(text)").foregroundStyle(.tertiary)
            pieces.append(part.kind == .edited ? piece + lines : piece)
        }
        if let fixed = work.fixedLabel { pieces.append(Text(fixed).foregroundStyle(.tertiary)) }
        if let failed = work.failedLabel { pieces.append(Text(failed).foregroundStyle(.red)) }
        guard let first = pieces.first else { return Text(verbatim: "") }
        return pieces.dropFirst().reduce(first) { $0 + Text("\u{2003}") + $1 }
    }
    /// " +39 −13", as `DiffStat` draws it.
    private var lines: Text {
        [(edits?.added ?? 0, "+", Color.green), (edits?.removed ?? 0, "−", Color.red)]
            .filter { $0.0 > 0 }
            .reduce(Text(verbatim: "")) { text, change in
                text + Text(verbatim: "\u{00A0}\(change.1)\(change.0)")
                    .font(.caption.monospaced().weight(.semibold))
                    .foregroundStyle(change.2)
            }
    }
    private var spoken: String {
        let parts = work.parts.map { part in
            guard part.kind == .edited, let edits else { return part.text }
            return "\(part.text), \(edits.added) added, \(edits.removed) removed"
        }
        return ([worked].compactMap { $0 } + parts + [work.fixedLabel, work.failedLabel].compactMap { $0 })
            .joined(separator: ", ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Button(action: toggle) {
                HStack(alignment: .firstTextBaseline, spacing: 7) {
                    ConversationMark(state: work.allFailed ? .failed : .done, running: false)
                        .environment(\.plainSteps, compact)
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
            .accessibilityLabel(spoken)
            .accessibilityValue(expanded ? "Expanded" : "Collapsed")
            if expanded, detailed {
                // Its rows are the list's own, under it.
                EmptyView()
            } else if expanded {
                VStack(alignment: .leading, spacing: conversationRowGap) {
                    ForEach(Array(work.rows.enumerated()), id: \.element.id) { index, row in
                        ConversationRowView(row: row, live: live, actions: actions).equatable()
                            .id(row.id)
                            .spaced(spaceAbove(index > 0 ? work.rows[index - 1] : nil, row, compact: compact))
                    }
                }
                .modifier(ConversationWorkRail())
            } else if !work.failed.isEmpty {
                // A step still failed shows while the turn is shut, so a failure
                // never folds into a clean-looking turn.
                ConversationRowView(row: .steps(work.failed.map { .tool($0) }), live: live, actions: actions)
            }
        }
    }

    private func toggle() {
        let kept = detailed ? actions.shut : actions.opened
        if kept.wrappedValue.contains(id) { kept.wrappedValue.remove(id) } else { kept.wrappedValue.insert(id) }
    }
}
