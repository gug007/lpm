import Foundation

/// Discard all changes, asked file by file.
struct DiscardPrompt: Equatable {
    /// A dialog has room for a few names; the rest are counted.
    private static let listed = 6

    let files: [GitFile]
    /// The project they are in, by the name it shows.
    let project: String

    private var paths: [String] { files.map(\.path) }
    private var what: String { files.count == 1 ? "1 file" : "\(files.count) files" }
    var title: String {
        files.isEmpty ? "Discard all changes in \(project)?" : "Discard changes to \(what) in \(project)?"
    }
    var confirm: String { paths.isEmpty ? "Discard changes" : "Discard \(what)" }

    var message: String {
        let undo = "lpm keeps a copy on the Mac for 7 days, so you can undo it."
        guard !paths.isEmpty else { return undo }
        var lines = paths.prefix(Self.listed).map { ($0 as NSString).lastPathComponent }
        if paths.count > Self.listed { lines.append("and \(paths.count - Self.listed) more") }
        return lines.joined(separator: "\n") + "\n\n" + newFiles + undo
    }

    /// What it does to the files the last commit doesn't have.
    private var newFiles: String {
        let new = files.filter(\.isNew).count
        if new == 0 { return "" }
        if new < files.count { return "\(new) of them \(new == 1 ? "is" : "are") new and will be deleted. " }
        if new == 1 { return "It is new and will be deleted. " }
        return "\(new == 2 ? "Both" : "All \(new)") are new and will be deleted. "
    }
}
