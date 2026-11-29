import Foundation

/// The other images in a previewed image's folder on the Mac, in the order Files
/// lists them, like the desktop viewer's arrows. Paths are the folder's: relative
/// to the project inside it, absolute outside it.
struct ImageSteps: Equatable {
    /// 1-based, as the title shows it.
    let position: Int
    let total: Int
    let previous: String?
    let next: String?

    var label: String { "\(position) / \(total)" }

    /// The image types the desktop viewer opens.
    private static let extensions: Set<String> = [
        "png", "jpg", "jpeg", "gif", "webp", "bmp", "tif", "tiff", "heic", "heif", "svg",
    ]

    static func isImage(_ name: String) -> Bool {
        extensions.contains((name as NSString).pathExtension.lowercased())
    }

    /// The folder to list for a file: its folder in the project, else its folder
    /// on the Mac when the Mac lists folders outside projects; nil for neither.
    static func folder(projectPath: String?, absolutePath: String?, outside: Bool) -> String? {
        if let projectPath { return (projectPath as NSString).deletingLastPathComponent }
        guard outside, let absolutePath, absolutePath.hasPrefix("/") else { return nil }
        return (absolutePath as NSString).deletingLastPathComponent
    }

    static func make(entries: [ProjectFileEntry], folder: String, name: String) -> ImageSteps? {
        let names = entries.filter { !$0.dir && isImage($0.name) }.map(\.name)
        guard names.count > 1, let at = names.firstIndex(of: name) else { return nil }
        func path(_ i: Int) -> String? {
            names.indices.contains(i) ? projectPath(folder, names[i]) : nil
        }
        return ImageSteps(position: at + 1, total: names.count, previous: path(at - 1), next: path(at + 1))
    }
}
