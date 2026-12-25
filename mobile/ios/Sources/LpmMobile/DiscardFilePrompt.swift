import Foundation

/// Discard of one file, asked and answered: a file the last commit doesn't have goes
/// back to nothing, so discarding it is called deleting it.
struct DiscardFilePrompt: Equatable {
    let path: String
    let deletes: Bool

    init(_ file: GitFile) {
        path = file.path
        deletes = file.isNew
    }

    private var name: String { (path as NSString).lastPathComponent }

    var title: String { deletes ? "Delete \(name)?" : "Discard changes to \(name)?" }
    var confirm: String { deletes ? "Delete File" : "Discard Changes" }
    var message: String {
        let what = deletes ? "\(path) is a new file, so discarding it deletes it."
            : "\(path) goes back to how it was at the last commit."
        return what + " lpm keeps a copy on the Mac for 7 days, so you can undo it."
    }
    /// What the app lock asks for.
    var reason: String { deletes ? "Delete \(name)" : "Discard the changes to \(name)" }
    /// The notice once it's done.
    var done: String { deletes ? "Deleted \(name)" : "Discarded changes to \(name)" }
}
