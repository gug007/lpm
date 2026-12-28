import SwiftUI

/// The files a turn changed, each opening what the turn's edits did to it under its row,
/// read only then. The first few show until the reader asks for all.
struct ConversationChangesCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.readerToggles) private var readerToggles
    let changes: ConversationChanges
    let source: AnswerSource
    /// Given when lpm saved the files before the turn, so each can be undone alone.
    var undo: TurnUndo?
    /// The tab's agent is at work.
    var held = false
    let onOpenPath: (String) -> Void
    let onReview: (String?) -> Void
    @State private var expanded = false
    @State private var opened: Set<String> = []

    private static let folded = 5

    var body: some View {
        let shown = expanded ? changes.files : Array(changes.files.prefix(Self.folded))
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Text(changes.files.count == 1 ? "1 file changed" : "\(changes.files.count) files changed")
                    .font(.subheadline.weight(.semibold))
                Spacer(minLength: 8)
                DiffStat(added: changes.added, removed: changes.removed)
            }
            .frame(minHeight: 36)
            .accessibilityElement(children: .combine)
            ForEach(shown) { file in
                Divider()
                ConversationChangedFileRow(file: file, source: source, undo: undo, held: held,
                                           open: opened.contains(file.path),
                                           onFold: {
                                               readerToggles(opens: !opened.contains(file.path))
                                               opened.formSymmetricDifference([file.path])
                                           },
                                           onOpenPath: onOpenPath, onReview: onReview)
                if opened.contains(file.path), !file.edits.isEmpty {
                    diff(file)
                }
            }
            if changes.files.count > Self.folded {
                Divider()
                Button(expanded ? "Show Less" : "Show All \(changes.files.count) Files") {
                    readerToggles.flip($expanded)
                }
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.secondary)
                .buttonStyle(.plain)
                .frame(minHeight: 36)
            }
        }
        .padding(.horizontal, 12)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }

    private func diff(_ file: ConversationChanges.File) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(file.edits) { edit in
                ConversationChangedFileEdit(source: source, item: edit, path: file.path)
            }
            Button("Open Diff") { onReview(model.projectPath(of: file.path, in: source.project)) }
                .font(.footnote.weight(.semibold))
        }
        .padding(.bottom, 12)
    }
}
