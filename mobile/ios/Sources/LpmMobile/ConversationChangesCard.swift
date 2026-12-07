import SwiftUI

/// The files a turn changed, each with its folder before its name, opening what the
/// turn's edits did to it under its row, read only then; the file itself is the icon at
/// its end. The first few show until the reader asks for all.
struct ConversationChangesCard: View {
    @Environment(AppModel.self) private var model
    let changes: ConversationChanges
    let source: AnswerSource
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
                row(file)
                if opened.contains(file.path), !file.edits.isEmpty {
                    diff(file)
                }
            }
            if changes.files.count > Self.folded {
                Divider()
                Button(expanded ? "Show Less" : "Show All \(changes.files.count) Files") { expanded.toggle() }
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.secondary)
                    .buttonStyle(.plain)
                    .frame(minHeight: 36)
            }
        }
        .padding(.horizontal, 12)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }

    private func row(_ file: ConversationChanges.File) -> some View {
        let inProject = model.projectPath(of: file.path, in: source.project)
        let folder = inProject.map { ($0 as NSString).deletingLastPathComponent } ?? ""
        let folds = !file.edits.isEmpty
        let open = opened.contains(file.path)
        return HStack(spacing: 8) {
            Button {
                if !folds {
                    onReview(inProject)
                } else if open {
                    opened.remove(file.path)
                } else {
                    opened.insert(file.path)
                }
            } label: {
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
                    if file.created {
                        Text("New")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.green)
                            .padding(.horizontal, 5)
                            .padding(.vertical, 1)
                            .background(Color.green.opacity(0.14), in: RoundedRectangle(cornerRadius: 4))
                    }
                    Spacer(minLength: 8)
                    DiffStat(added: file.added ?? 0, removed: file.removed ?? 0)
                }
                .frame(minHeight: 40)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint(folds ? (open ? "Hides what changed in the file" : "Shows what changed in the file")
                                     : "Opens what changed in the file")
            Button { onOpenPath(file.path) } label: {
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
