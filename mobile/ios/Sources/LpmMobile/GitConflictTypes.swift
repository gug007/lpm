import Foundation

/// One file of a merge that stopped on conflicts.
struct GitConflictFile: Identifiable, Equatable {
    let path: String
    /// Conflicts left in the file.
    let conflicts: Int
    /// The line the first of them is on, 0 when none is left.
    let firstLine: Int
    let resolved: Bool
    /// Why it's in conflict though git put no markers in it: `theirsDeleted`, `binary`…
    let unmarked: String?

    var id: String { path }

    init(_ o: [String: Any]) {
        path = o["path"] as? String ?? ""
        conflicts = o["conflicts"] as? Int ?? 0
        firstLine = o["firstLine"] as? Int ?? 0
        resolved = o["resolved"] as? Bool ?? false
        unmarked = o["unmarked"] as? String
    }

    /// How the file stands, as the desktop's row says it. `used` is the side it was
    /// resolved with from here.
    func label(_ sides: GitConflictSides, used: GitConflictSide?) -> String {
        if resolved { return used.map { "resolved · \(sides.label($0))" } ?? "resolved" }
        if conflicts == 0 {
            return switch unmarked {
            case "oursDeleted": "deleted in \(sides.name(.ours))"
            case "theirsDeleted": "deleted in \(sides.name(.theirs))"
            case "bothDeleted": "deleted in both"
            case "binary": "binary file"
            default: "no markers left"
            }
        }
        return "\(conflicts) conflict\(conflicts == 1 ? "" : "s")"
    }
}

/// Whose version of a file to keep, as Git calls them; `GitConflictSides` has the names
/// they are shown by.
enum GitConflictSide: String {
    case ours, theirs
}

/// What a merge, a pull or a rebase left to work through (`git`'s `merge`).
struct GitMergeState: Equatable {
    /// A merge or a rebase is in progress, so it can be continued or aborted; a stash's
    /// conflicts can only be worked through.
    let merging: Bool
    let rebasing: Bool
    /// What is being merged in, or what a rebase goes on top of.
    let source: String
    /// The branch being rebased, as nothing is checked out by name meanwhile.
    let branch: String
    let files: [GitConflictFile]
    /// What the AI working through them is doing; nil when none is.
    let resolving: String?

    init?(_ value: Any?) {
        guard let o = value as? [String: Any] else { return nil }
        merging = o["merging"] as? Bool ?? false
        rebasing = o["rebasing"] as? Bool ?? false
        source = o["source"] as? String ?? ""
        branch = o["branch"] as? String ?? ""
        files = (o["files"] as? [[String: Any]] ?? []).map(GitConflictFile.init)
        resolving = (o["resolving"] as? [String: Any]).map { $0["line"] as? String ?? "" }
        if files.isEmpty { return nil }
    }

    var open: Bool { merging || rebasing }
    /// What is in progress: "merge" or "rebase".
    var verb: String { rebasing ? "rebase" : "merge" }

    var remaining: Int { files.filter { !$0.resolved }.count }

    var progress: String {
        "\(files.count - remaining) of \(files.count) file\(files.count == 1 ? "" : "s") resolved"
    }

    func title(into target: String) -> String {
        if rebasing {
            if branch.isEmpty { return "Rebase conflicts" }
            return source.isEmpty ? "Rebasing \(branch)" : "Rebasing \(branch) onto \(source)"
        }
        if source.isEmpty { return "Merge conflicts" }
        return target.isEmpty ? "Merging \(source)" : "Merging \(source) into \(target)"
    }
}

/// A step of an AI run on a project's conflicts, whoever started it.
struct GitMergeRun {
    let project: String
    let running: Bool
    let line: String
    /// Ended without failing: the files that still have conflicts.
    let left: Int?
    /// Ended: a merge is left to commit.
    let merging: Bool
    let error: String?

    init(_ o: [String: Any]) {
        project = o["project"] as? String ?? ""
        running = o["running"] as? Bool ?? false
        line = o["line"] as? String ?? ""
        left = o["left"] as? Int
        merging = o["merging"] as? Bool ?? false
        error = o["error"] as? String
    }
}

/// What going back to before the conflicts is called.
enum GitAbort: Equatable {
    case merge, rebase
    /// A pull that stopped on them.
    case pull

    var failure: String {
        switch self {
        case .merge: "Couldn't abort the merge"
        case .rebase: "Couldn't abort the rebase"
        case .pull: "Couldn't undo the pull"
        }
    }

    var done: String {
        switch self {
        case .merge: "Merge aborted"
        case .rebase: "Rebase aborted"
        case .pull: "Pull undone"
        }
    }
}

/// What the phone asked the Mac to do about a project's conflicts.
enum GitConflictOp: Equatable {
    case resolve, stop
    case abort(GitAbort)
    /// Commits the merge, or goes on with the rebase.
    case commit(GitMergeState)
    case take(path: String, side: GitConflictSide)
    case markResolved(path: String)

    /// The file it's about, when it's one.
    var path: String? {
        switch self {
        case .take(let path, _), .markResolved(let path): path
        default: nil
        }
    }

    /// The request it sends, which its reply is named by.
    var verb: String {
        switch self {
        case .resolve: "gitMergeResolve"
        case .stop: "gitMergeStop"
        case .abort: "gitMergeAbort"
        case .commit: "gitMergeContinue"
        case .take: "gitConflictTake"
        case .markResolved: "gitConflictResolved"
        }
    }

    /// What the alert says when the Mac refuses it.
    var failure: String {
        switch self {
        case .resolve: "Couldn't resolve the conflicts"
        case .stop: "Couldn't stop"
        case .abort(let what): what.failure
        case .commit(let merge): "Couldn't continue the \(merge.verb)"
        case .take(let path, _): "Couldn't resolve \((path as NSString).lastPathComponent)"
        case .markResolved: "Couldn't mark it resolved"
        }
    }

    /// A merge commit runs the project's hooks; the rest are quick.
    var seconds: Double {
        if case .commit = self { return 120 }
        return 30
    }
}
