import SwiftUI

/// A path row's name in the "@" menu: the file or folder itself first, then where it
/// lives, dimmed and cut at its start, so deep rows stay easy to tell apart. Mirrors
/// the desktop's MentionPathName.
struct MentionPathName: View {
    let path: String

    var body: some View {
        let (name, folder) = Self.parts(path)
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(name)
                .font(.system(size: 14, design: .monospaced))
                .foregroundStyle(.primary).lineLimit(1).truncationMode(.middle)
                .layoutPriority(1)
            if !folder.isEmpty {
                Text(folder)
                    .font(.system(size: 12))
                    .foregroundStyle(.secondary).lineLimit(1).truncationMode(.head)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(path)
    }

    static func parts(_ path: String) -> (name: String, folder: String) {
        let body = path.hasSuffix("/") ? path.dropLast() : path[...]
        guard let cut = body.lastIndex(of: "/") else { return (path, "") }
        return (String(path[path.index(after: cut)...]), String(path[..<cut]))
    }
}
