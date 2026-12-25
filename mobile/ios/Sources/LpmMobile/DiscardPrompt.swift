import Foundation

/// Discard all changes, asked file by file.
struct DiscardPrompt: Equatable {
    /// A dialog has room for a few names; the rest are counted.
    private static let listed = 6

    let paths: [String]

    private var what: String { paths.count == 1 ? "1 file" : "\(paths.count) files" }
    var title: String { paths.isEmpty ? "Discard all changes?" : "Discard changes to \(what)?" }
    var confirm: String { paths.isEmpty ? "Discard changes" : "Discard \(what)" }

    var message: String {
        let undo = "lpm keeps a copy on the Mac for 7 days, so you can undo it."
        guard !paths.isEmpty else { return undo }
        var lines = paths.prefix(Self.listed).map { ($0 as NSString).lastPathComponent }
        if paths.count > Self.listed { lines.append("and \(paths.count - Self.listed) more") }
        return lines.joined(separator: "\n") + "\n\n" + undo
    }
}
