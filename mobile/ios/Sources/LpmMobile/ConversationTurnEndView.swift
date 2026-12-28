import SwiftUI

/// Under a finished turn with no reply to say it: how long the agent worked, the files
/// it changed, and undoing it.
struct ConversationTurnEndView: View {
    let end: ConversationTurnEnd
    let source: AnswerSource
    /// The tab's agent is at work.
    var held = false
    let onOpenPath: (String) -> Void
    let onReview: (String?) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let worked = end.worked {
                Label("Worked \(formatDuration(Int(worked.rounded())))", systemImage: "clock")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            if let changes = end.changes {
                ConversationChangesCard(changes: changes, source: source, undo: end.undo, held: held,
                                        onOpenPath: onOpenPath, onReview: onReview)
            }
            if let undo = end.undo {
                ConversationUndoTurnButton(undo: undo, source: source, held: held)
            }
        }
    }
}

extension AppModel {
    /// The path git knows an agent's file by in `project`: the changed file whose path
    /// ends the agent's.
    func projectPath(of path: String, in project: String) -> String? {
        if let relative = relativeProjectPath(path) { return relative }
        return git.snapshots[project]?.files.first { path.hasSuffix("/" + $0.path) }?.path
    }
}

extension String {
    /// What comes before the last name in a path, with its slash: "" for a bare name.
    var folderPart: String { String(dropLast((self as NSString).lastPathComponent.count)) }
}
