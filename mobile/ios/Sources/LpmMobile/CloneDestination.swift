import Foundation

/// Where a clone goes: its name as a folder inside the picked one.
struct CloneDestination: Equatable {
    let path: String
    /// The folder already there, as the Mac spells it; nil while the name is free.
    let taken: String?

    /// `siblings` are the folders inside `parent`. Nil until both are filled in.
    init?(parent: String, siblings: [String], name: String) {
        guard !parent.isEmpty, !name.isEmpty else { return nil }
        let base = parent.hasSuffix("/") ? parent : parent + "/"
        path = base + name
        // A Mac's disk takes Shop and shop for the same folder.
        taken = siblings.first { $0.caseInsensitiveCompare(name) == .orderedSame }.map { base + $0 }
    }
}
