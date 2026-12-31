import Foundation

/// What the run of a to-do to review left (`todoResult` in PROTOCOL.md).
struct TodoResult: Equatable {
    /// How much it changed, or how much is uncommitted where it ran when the Mac
    /// can't tell the two apart.
    struct Changes: Equatable {
        let files: Int
        let added: Int
        let removed: Int
        let ofRun: Bool
        /// There's something to open in Review Changes.
        let uncommitted: Bool

        init?(_ o: [String: Any]?) {
            guard let o, let files = (o["files"] as? NSNumber)?.intValue else { return nil }
            self.files = files
            added = (o["added"] as? NSNumber)?.intValue ?? 0
            removed = (o["removed"] as? NSNumber)?.intValue ?? 0
            ofRun = o["run"] as? Bool ?? false
            uncommitted = o["uncommitted"] as? Bool ?? false
        }
    }

    let id: String
    /// Where it ran, a copy's name for a run in one; "" once that's gone.
    let project: String
    /// The open tab its agent is in; "" when it's closed.
    let tab: String
    let answer: String?
    let changes: Changes?

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        project = o["project"] as? String ?? ""
        tab = o["tab"] as? String ?? ""
        answer = o["answer"] as? String
        changes = Changes(o["changes"] as? [String: Any])
    }

    /// Where Open Tab goes, while there's a tab to open.
    var tabRef: (project: String, tab: String)? {
        project.isEmpty || tab.isEmpty ? nil : (project, tab)
    }

    private static let longLines = 8
    private static let longText = 480

    /// An answer long enough to be cut until Show more, as the desktop's card cuts it.
    static func isLong(_ answer: String) -> Bool {
        answer.count > longText || answer.components(separatedBy: "\n").count > longLines
    }
}
