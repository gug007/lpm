import SwiftUI

/// The file an edit changed, as its change's header names it.
struct ConversationDiffFile: Equatable {
    /// As the agent named it.
    let path: String
    let project: String
    let added: Int?
    let removed: Int?

    /// Only an edit with a file.
    init?(_ project: String, _ tool: ConversationTool) {
        guard tool.what == "edit", !tool.path.isEmpty else { return nil }
        path = tool.path
        self.project = project
        added = tool.added
        removed = tool.removed
    }
}

/// The file an edit changed, over its diff: its name, the folder it's in, how many
/// lines went in and out, and the way to the file and its path.
struct ConversationDiffHeader: View {
    @Environment(AppModel.self) private var model
    let file: ConversationDiffFile
    let onOpenPath: (String) -> Void

    var body: some View {
        let path = model.projectPath(of: file.path, in: file.project) ?? file.path
        let name = (path as NSString).lastPathComponent
        let folder = path.hasSuffix(name) ? String(path.dropLast(name.count)) : ""
        HStack(spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(name)
                    .fontWeight(.semibold)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .layoutPriority(1)
                if !folder.isEmpty {
                    Text(folder)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .truncationMode(.head)
                }
            }
            .font(.system(.caption, design: .monospaced))
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
            if file.added != nil || file.removed != nil {
                DiffStat(added: file.added ?? 0, removed: file.removed ?? 0)
                    .layoutPriority(1)
            }
            Button { onOpenPath(file.path) } label: {
                Label("Open", systemImage: "doc.text")
                    .font(.caption)
                    .padding(.horizontal, 6)
                    .frame(minHeight: 28)
                    .contentShape(Rectangle())
            }
            .layoutPriority(1)
            CopyIconButton(text: file.path, label: "Copy Path", size: CGSize(width: 28, height: 28), font: .caption)
                .layoutPriority(1)
        }
        .buttonStyle(.plain)
        .foregroundStyle(.secondary)
        .padding(.leading, 10)
        .padding(.trailing, 4)
        .frame(minHeight: 32)
    }
}
