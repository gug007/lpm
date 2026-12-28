import Foundation

/// What merging a copy into the project it was made from would bring, in the words of
/// the desktop's Git menu (copyMerge.ts).
struct CopyMerge: Equatable {
    /// The branch the original is on; empty when none is checked out.
    let into: String
    /// The copy's commits that branch doesn't have.
    let commits: Int
    /// Files that aren't committed, which stay in the copy.
    var uncommitted: Int
    /// Git waits on a merge or a rebase in the original.
    let open: Bool

    init?(_ value: Any?) {
        guard let o = value as? [String: Any], let commits = o["commits"] as? Int else { return nil }
        self.commits = commits
        into = o["into"] as? String ?? ""
        uncommitted = o["uncommitted"] as? Int ?? 0
        open = o["open"] as? Bool ?? false
    }

    var note: String { commits > 0 ? count : "Up to date" }

    /// What the merge moves, and what it leaves behind.
    func question(original: String, item: String) -> String {
        if open { return "\(original) is in the middle of another merge. Finish or abort that one first." }
        let place = into.isEmpty ? original : "\(into), the branch \(original) is on"
        let moves = "\(count) from this \(item) \(commits == 1 ? "goes" : "go") into \(place)."
        return [moves, stays(item)].compactMap { $0 }.joined(separator: "\n\n")
    }

    func stays(_ item: String) -> String? {
        guard uncommitted > 0 else { return nil }
        let files = uncommitted == 1 ? "1 file" : "\(uncommitted) files"
        return "\(files) with changes that aren't committed \(uncommitted == 1 ? "stays" : "stay") in the \(item) only."
    }

    private var count: String { commits == 1 ? "1 commit" : "\(commits) commits" }
}

extension GitSnapshot {
    /// Changes with the commits a merge into the original would bring.
    var mergeKey: String { "\(branch)|\(ahead)|\(onlyHere?.head ?? "")" }
}

/// How a merge into the original ended.
enum CopyMergeOutcome: Equatable {
    case merged(stays: String?)
    case conflicts
    case failed(String)
}
