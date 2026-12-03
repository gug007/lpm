import SwiftUI

/// Under a finished turn: how long the agent worked, and the files it changed, each
/// with its folder before its name, opening the project's review at what changed in
/// it; the file itself is the icon at its end.
struct ConversationTurnEndView: View {
    @Environment(AppModel.self) private var model
    let end: ConversationTurnEnd
    let project: String
    let onOpenPath: (String) -> Void
    let onReview: (String?) -> Void
    @State private var expanded = false

    private static let folded = 5

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let worked = end.worked {
                Label("Worked \(formatDuration(Int(worked.rounded())))", systemImage: "clock")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            if let changes = end.changes { card(changes) }
        }
    }

    private func card(_ changes: ConversationChanges) -> some View {
        let shown = expanded ? changes.files : Array(changes.files.prefix(Self.folded))
        return VStack(alignment: .leading, spacing: 0) {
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
        let inProject = model.projectPath(of: file.path, in: project)
        let folder = inProject.map { ($0 as NSString).deletingLastPathComponent } ?? ""
        return HStack(spacing: 8) {
            Button { onReview(inProject) } label: {
                HStack(spacing: 8) {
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
            .accessibilityHint("Opens what changed in the file")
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

}

extension AppModel {
    /// The path git knows an agent's file by in `project`: the changed file whose path
    /// ends the agent's.
    func projectPath(of path: String, in project: String) -> String? {
        if let relative = relativeProjectPath(path) { return relative }
        return git.snapshots[project]?.files.first { path.hasSuffix("/" + $0.path) }?.path
    }
}
