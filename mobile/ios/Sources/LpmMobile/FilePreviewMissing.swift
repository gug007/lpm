import SwiftUI

/// A preview whose file is gone: what may have happened to it, and the way on to it.
struct FilePreviewMissing: View {
    /// The project's path for the file, else the one on the Mac.
    let path: String
    /// Looks for the file's name in the project; nil where its files can't be listed.
    let onFind: (() -> Void)?
    let onRetry: () -> Void

    var body: some View {
        ContentUnavailableView {
            Label("This file is no longer here", systemImage: "doc.questionmark")
        } description: {
            Text(Self.message(path))
        } actions: {
            if let onFind {
                Button("Find by Name", action: onFind)
                    .buttonStyle(.borderedProminent)
            }
            Button("Retry", action: onRetry)
                .buttonStyle(.bordered)
        }
        .buttonBorderShape(.capsule)
    }

    static func message(_ path: String) -> String {
        relativeProjectPath(path) == nil ? "\(path) was moved, renamed or deleted."
            : "\(path) was moved, renamed or deleted, or isn't on this branch."
    }
}
