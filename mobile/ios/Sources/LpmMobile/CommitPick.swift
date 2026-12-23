import Foundation

/// The changes ticked in one file, as the desktop's commit window keeps them.
struct CommitPick: Equatable {
    /// How a tick finds its change again once the file has changed: the same lines in
    /// the same place, or, after a hook reformatted them, the place alone.
    enum Carry { case text, place }

    let path: String
    let stamp: String
    var ticked: Set<Int>
    let changes: [CommitChange]

    /// The file goes in without some of its changes.
    var leavesSome: Bool { ticked.count < changes.count }
    var added: Int { ticked.reduce(0) { $0 + changes[$1].added.count } }
    var removed: Int { ticked.reduce(0) { $0 + changes[$1].removed.count } }

    /// "1 of 2 changes", while it leaves some.
    var leftText: String? { leavesSome ? "\(ticked.count) of \(changes.count) changes" : nil }

    /// As `gitCommit`, `gitScanSecrets` and `gitGenMessage` carry it.
    var frame: [String: Any] { ["path": path, "stamp": stamp, "parts": ticked.sorted()] }

    /// The ticks on the file as it is now, and whether one has no change to go to.
    func carried(to file: CommitFileChanges, by carry: Carry) -> (pick: CommitPick, lost: Bool) {
        if file.stamp == stamp { return (self, false) }
        let kept = ticked.compactMap { i -> Int? in
            let was = changes[i]
            let samePlace = file.changes.firstIndex {
                $0.oldStart == was.oldStart && $0.removed.count == was.removed.count
            }
            guard let at = samePlace else { return nil }
            let now = file.changes[at]
            return carry == .place || (now.removed == was.removed && now.added == was.added) ? at : nil
        }
        let pick = CommitPick(path: path, stamp: file.stamp, ticked: Set(kept), changes: file.changes)
        return (pick, kept.count < ticked.count)
    }
}

/// A changed file as the changes it goes in by (`gitFileParts`); no `file` for one
/// that only goes in whole.
struct FilePartsReply {
    let reqId: String
    let file: CommitFileChanges?
    let error: String?

    init(_ o: [String: Any]) {
        reqId = o["reqId"] as? String ?? ""
        let ok = o["ok"] as? Bool ?? false
        file = ok ? CommitFileChanges(o["file"] as? [String: Any]) : nil
        error = ok ? nil : (o["error"] as? String ?? "Couldn't read the file's changes.")
    }
}

extension Wire {
    static func gitFileParts(project: String, path: String, reqId: String) -> String {
        json(["t": "gitFileParts", "project": project, "path": path, "reqId": reqId])
    }

    /// `parts` goes only with picks, which only a Mac that takes them gets to have.
    static func pickFields(_ frame: [String: Any], _ picks: [CommitPick]) -> [String: Any] {
        picks.isEmpty ? frame : frame.merging(["parts": picks.map(\.frame)]) { _, new in new }
    }
}
