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
/// lines went in and out, Wrap for one with a long line, and the way to the file and its
/// path.
struct ConversationDiffHeader: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openConversationFile) private var openFile
    let file: ConversationDiffFile
    /// A line may run past the edge, so it offers Wrap.
    var wraps = false
    /// The line its change starts at, which the file opens at.
    var changedAt: () -> Int = { 0 }
    let onOpenPath: (String) -> Void

    var body: some View {
        let path = model.projectPath(of: file.path, in: file.project) ?? file.path
        let name = (path as NSString).lastPathComponent
        let folder = path.hasSuffix(name) ? String(path.dropLast(name.count)) : ""
        HStack(spacing: 8) {
            ViewThatFits(in: .horizontal) {
                if !folder.isEmpty {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        title(name)
                        Text(folder)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .truncationMode(.head)
                            .frame(minWidth: 44, idealWidth: 44, maxWidth: .infinity, alignment: .leading)
                    }
                }
                title(name)
            }
            .font(.system(.caption, design: .monospaced))
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(folder.isEmpty ? name : "\(name), \(folder)")
            if file.added != nil || file.removed != nil {
                DiffStat(added: file.added ?? 0, removed: file.removed ?? 0)
                    .layoutPriority(1)
            }
            if wraps { CodeWrapButton().layoutPriority(1) }
            Button(action: open) {
                // Beside Wrap its icon says enough, which leaves the name its room.
                Group {
                    if wraps {
                        Label("Open", systemImage: "doc.text").labelStyle(.iconOnly)
                    } else {
                        Label("Open", systemImage: "doc.text")
                    }
                }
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

    private func open() {
        let line = changedAt()
        if line > 0, let openFile { openFile(file.path, at: line) } else { onOpenPath(file.path) }
    }

    private func title(_ name: String) -> some View {
        Text(name)
            .fontWeight(.semibold)
            .foregroundStyle(.primary)
            .lineLimit(1)
    }
}
