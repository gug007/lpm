import SwiftUI

/// A turn the reader stopped, at the stop: how far its to-dos got, the files it had
/// edited, and the to-do it was about to do. Under the last entry, with the agent
/// idle, it offers to go on, or to undo the turn's edits from its prompt, or from what
/// lpm saved as the turn started where the agent can't rewind. The desktop's
/// ConversationStopRecap.
struct ConversationStopRecapCard: View {
    let recap: ConversationStopRecap
    /// What the stop's notice says: "You stopped Claude after 2m 14s".
    let said: String
    /// It's the last entry and the agent is idle.
    let next: Bool
    let onContinue: () -> Void
    /// Asks to go back to before a prompt; nil where the agent can't.
    let onRewind: ((ConversationItem) -> Void)?
    /// The tab, for undoing the turn from the files lpm saved before it.
    let source: AnswerSource

    private static let shownNames = 3

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label {
                Text(said)
            } icon: {
                Image(systemName: "stop.fill").font(.system(size: 9)).foregroundStyle(.secondary)
            }
            .font(.subheadline.weight(.semibold))
            VStack(alignment: .leading, spacing: 4) {
                if let todos = recap.todos {
                    line("checkmark.circle") {
                        Text("\(todos.done) of \(todos.total) \(todos.total == 1 ? "to-do" : "to-dos") done")
                    }
                }
                if let changes = recap.changes {
                    line("pencil") {
                        HStack(spacing: 6) {
                            Text("Edited \(changes.files.count == 1 ? "1 file" : "\(changes.files.count) files")")
                            DiffStat(added: changes.added, removed: changes.removed)
                            Text(names(changes))
                                .font(.system(.caption, design: .monospaced))
                                .foregroundStyle(.tertiary)
                                .lineLimit(1)
                        }
                    }
                }
                if let what = recap.next {
                    line("arrow.right") {
                        (Text("Next was ").foregroundStyle(.secondary) + Text(what).foregroundStyle(.primary))
                            .lineLimit(2)
                    }
                }
            }
            .font(.footnote)
            .foregroundStyle(.secondary)
            if next {
                HStack(spacing: 12) {
                    Button("Continue", action: onContinue)
                        .buttonStyle(.bordered)
                        .buttonBorderShape(.capsule)
                        .controlSize(.small)
                    if let rewind = onRewind, let prompt = recap.prompt, recap.changes != nil {
                        Button("Undo Edits…") { rewind(prompt) }
                            .font(.footnote.weight(.semibold))
                    } else if let undo = TurnUndo(recap.prompt, paths: recap.changes?.files.map(\.path) ?? []) {
                        ConversationUndoTurnButton(undo: undo, source: source, held: false)
                    }
                }
                .padding(.top, 4)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }

    private func line(_ symbol: String, @ViewBuilder _ content: () -> some View) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Image(systemName: symbol).foregroundStyle(.tertiary).frame(width: 14).accessibilityHidden(true)
            content()
        }
    }

    private func names(_ changes: ConversationChanges) -> String {
        let shown = changes.files.prefix(Self.shownNames).map(\.name).joined(separator: ", ")
        let more = changes.files.count - Self.shownNames
        return more > 0 ? "\(shown) and \(more) more" : shown
    }
}
