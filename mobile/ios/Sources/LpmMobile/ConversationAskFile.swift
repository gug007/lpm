import SwiftUI

/// Under a title naming the file a question is about: the folder it's in, and in a
/// conversation the ways to it and Wrap for a long line. The desktop's ConversationAskFile.
struct ConversationAskFile: View {
    @Environment(AppModel.self) private var model
    let path: String
    let project: String
    /// It's there already, to open.
    var opens = false
    /// A line of its code may run past the edge.
    var wraps = false
    /// Nil on a card with room for the folder alone.
    var onOpenPath: ((String) -> Void)?

    var body: some View {
        let folder = (onOpenPath == nil ? path : model.projectPath(of: path, in: project) ?? path).folderPart
        if !folder.isEmpty || onOpenPath != nil {
            HStack(spacing: 4) {
                if !folder.isEmpty {
                    Text(folder)
                        .font(.system(.caption, design: .monospaced))
                        .lineLimit(1)
                        .truncationMode(.head)
                        .padding(.trailing, 4)
                }
                if let onOpenPath {
                    HStack(spacing: 4) {
                        if opens {
                            Button { onOpenPath(path) } label: {
                                Label("Open File", systemImage: "doc.text")
                                    .font(.caption.weight(.medium))
                                    .padding(.trailing, 6)
                                    .frame(minHeight: 28)
                                    .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                        }
                        CopyIconButton(text: path, label: "Copy Path", size: CGSize(width: 28, height: 28), font: .caption)
                        if wraps { CodeWrapButton() }
                    }
                    .fixedSize()
                }
            }
            .foregroundStyle(.secondary)
            .padding(.vertical, onOpenPath == nil ? 0 : -4)
        }
    }
}
