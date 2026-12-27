import Foundation

/// What usually follows a push, on its notice, as on the desktop's toast.
enum GitNextStep: Equatable {
    case checks
    case createPr

    var label: String {
        switch self {
        case .checks: "Watch checks"
        case .createPr: "Create PR"
        }
    }

    /// Watching the checks of a branch that has some; else a pull request for one
    /// that has none. `known` is whether the Mac has said how the branch stands on CI.
    static func afterPush(checks: GitChecks?, known: Bool, snapshot: GitSnapshot?) -> GitNextStep? {
        if checks?.verdict != nil, checks?.pr != nil { return .checks }
        if known, checks?.pr == nil, let snapshot, snapshot.takesPullRequest { return .createPr }
        return checks?.verdict == nil ? nil : .checks
    }

    /// The branch is ready for a pull request: all of it pushed, with commits the main
    /// branch lacks, and none made for it yet.
    static func readyForPr(checks: GitChecks?, known: Bool, snapshot: GitSnapshot) -> Bool {
        known && checks?.pr == nil && snapshot.takesPullRequest && snapshot.hasUpstream && snapshot.ahead == 0
            && snapshot.ownCommits ?? 0 > 0 && snapshot.merge?.open != true
    }
}

private extension GitSnapshot {
    var takesPullRequest: Bool {
        ghCli && !detached && !defaultBranch.isEmpty && branch != defaultBranch
    }
}
