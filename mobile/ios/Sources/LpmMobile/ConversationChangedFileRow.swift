import SwiftUI

/// One file a turn changed: its folder before its name, what the turn did to it, undoing
/// that alone, and the file itself.
struct ConversationChangedFileRow: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openConversationFile) private var openFile
    let file: ConversationChanges.File
    let source: AnswerSource
    /// Given when lpm saved the files before the turn.
    let undo: TurnUndo?
    /// The tab's agent is at work.
    let held: Bool
    let open: Bool
    let onFold: () -> Void
    let onOpenPath: (String) -> Void
    let onReview: (String?) -> Void

    var body: some View {
        let inProject = model.projectPath(of: file.path, in: source.project)
        let folder = inProject.map { ($0 as NSString).deletingLastPathComponent } ?? ""
        let folds = !file.edits.isEmpty
        HStack(spacing: 8) {
            Button { folds ? onFold() : onReview(inProject) } label: {
                HStack(spacing: 8) {
                    if folds {
                        Image(systemName: "chevron.right")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.secondary)
                            .rotationEffect(.degrees(open ? 90 : 0))
                    }
                    (Text(folder.isEmpty ? "" : folder + "/").foregroundStyle(.secondary) + Text(file.name))
                        .font(.system(.subheadline, design: .monospaced))
                        .lineLimit(1)
                        .truncationMode(.head)
                    if file.created, !file.undone {
                        Text("New")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.green)
                            .padding(.horizontal, 5)
                            .padding(.vertical, 1)
                            .background(Color.green.opacity(0.14), in: RoundedRectangle(cornerRadius: 4))
                    }
                    Spacer(minLength: 8)
                    DiffStat(added: file.added ?? 0, removed: file.removed ?? 0)
                        .opacity(file.undone ? 0.5 : 1)
                    if file.undone {
                        Text("Undone")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .fixedSize()
                    }
                }
                .frame(minHeight: 40)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint(folds ? (open ? "Hides what changed in the file" : "Shows what changed in the file")
                                     : "Opens what changed in the file")
            HStack(spacing: 0) {
                if let undo, !file.undone, model.canUndoFile {
                    ConversationUndoFileButton(undo: undo, source: source,
                                               file: UndoTarget.File(path: file.path, name: file.name,
                                                                     from: inProject ?? file.path),
                                               held: held)
                }
                Button(action: openAtChange) {
                    Image(systemName: "doc.text")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .frame(width: 32, height: 40)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Open \(file.name)")
            }
        }
    }

    /// Its newest edit's lines are still where that says.
    private func openAtChange() {
        guard let openFile, !file.undone, !file.created, let newest = file.edits.last else {
            return onOpenPath(file.path)
        }
        Task {
            await model.conversations.loadDetail(source, newest)
            var line = 0
            if case .parts(let parts)? = model.conversations.detail(source, newest) { line = parts.changedLine }
            if line > 0 { openFile(file.path, at: line) } else { onOpenPath(file.path) }
        }
    }
}
