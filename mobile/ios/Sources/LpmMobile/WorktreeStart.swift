import Foundation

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

    func note(from: GitBranch?) -> String {
        if choices.isEmpty { return "Nothing is committed here yet, and a worktree needs a commit to start from." }
        let here = detached ? "the commit you're on" : branch
        if let from {
            if from.isRemote { return "Starts from the last commit fetched from \(from.remote), not from \(here)." }
            return from.behind > 0
                ? "Starts from \(from.name)'s last commit here, \(from.behind) behind origin/\(from.name)."
                : "Starts from \(from.name)'s last commit, not from \(here)."
        }
        let separate = choices.first { $0.name == defaultBranch }.map { " Pick \($0.id) for separate work." } ?? ""
        if detached { return "The commit you're on, which is on no branch.\(separate)" }
        if branch != defaultBranch { return "The branch you're on, so its commits come along.\(separate)" }
        return behind > 0 ? "The branch you're on, \(behind) behind origin." : "The branch you're on."
    }
}
