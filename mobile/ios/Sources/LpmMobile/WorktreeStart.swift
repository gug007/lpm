import SwiftUI

/// The branches a new worktree can start from, and what comes along with the one
/// picked, in the words of the desktop's Start from (`worktreeStart.ts`).
struct WorktreeStart {
    /// The branch the project is on, or its commit when it's on none.
    let branch: String
    let detached: Bool
    let behind: Int
    let defaultBranch: String
    /// The branch the project is on, then the default one, then the rest as they came.
    /// Origin's follows a local branch it is ahead of, which the Mac's list leaves out.
    let choices: [GitBranch]

    init(_ git: GitSnapshot, branches: [GitBranch]) {
        branch = git.branch
        detached = git.detached
        behind = git.behind
        defaultBranch = git.defaultBranch
        let isOn = { (b: GitBranch) in !git.detached && !b.isRemote && b.name == git.branch }
        let on = branches.filter(isOn)
        let main = branches.filter { !isOn($0) && $0.name == git.defaultBranch }
        let rest = branches.filter { !isOn($0) && $0.name != git.defaultBranch }
        choices = (on + main + rest).flatMap { b -> [GitBranch] in
            let ahead = GitBranch(name: b.name, remote: "origin")
            let listed = branches.contains { $0.id == ahead.id }
            return !b.isRemote && b.behind > 0 && !listed ? [b, ahead] : [b]
        }
    }

    func isOn(_ b: GitBranch) -> Bool { !detached && !b.isRemote && b.name == branch }

    /// What to start from for a pick: nil for the commit the project is on.
    func from(_ picked: GitBranch) -> GitBranch? { isOn(picked) ? nil : picked }

    func isPicked(_ b: GitBranch, from: GitBranch?) -> Bool {
        from.map { $0.id == b.id } ?? isOn(b)
    }

    /// What comes along with the start picked. When origin's branch is ahead, `behind`
    /// says how far and `rest` ends the line, with origin's in `latest` to start from instead.
    struct Line: Equatable {
        var text: String
        var behind = ""
        var rest = ""
        var latest: GitBranch?

        var shown: Text { Text(text) + Text(behind).foregroundStyle(.orange) + Text(rest) }
    }

    private func latest(of b: GitBranch?) -> GitBranch? {
        guard let b, !b.isRemote, b.behind > 0 else { return nil }
        return GitBranch(name: b.name, remote: "origin")
    }

    func line(from: GitBranch?) -> Line {
        if choices.isEmpty {
            return Line(text: "Nothing is committed here yet, and a worktree needs a commit to start from.")
        }
        let here = detached ? "the commit you're on" : branch
        if let from {
            if from.isRemote {
                return Line(text: "Starts from the last commit fetched from \(from.remote), not from \(here).")
            }
            return from.behind > 0
                ? Line(text: "Starts from \(from.name)'s last commit here, ",
                       behind: "\(from.behind) behind origin/\(from.name)", rest: ".", latest: latest(of: from))
                : Line(text: "Starts from \(from.name)'s last commit, not from \(here).")
        }
        let separate = choices.first { $0.name == defaultBranch }.map { " Pick \($0.id) for separate work." } ?? ""
        if detached { return Line(text: "The commit you're on, which is on no branch.\(separate)") }
        let along = branch == defaultBranch ? "." : ", so its commits come along.\(separate)"
        let on = choices.first(where: isOn)
        // A branch can also follow another one's on origin, which it may be behind.
        let missing = on.flatMap { $0.behind > 0 ? $0.behind : nil } ?? (branch == defaultBranch ? behind : 0)
        return missing > 0
            ? Line(text: "The branch you're on, ", behind: "\(missing) behind origin", rest: along, latest: latest(of: on))
            : Line(text: "The branch you're on\(along)")
    }
}
