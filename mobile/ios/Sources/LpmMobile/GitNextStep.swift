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
        if known, checks?.pr == nil, let snapshot, snapshot.ghCli, !snapshot.detached,
           !snapshot.defaultBranch.isEmpty, snapshot.branch != snapshot.defaultBranch {
            return .createPr
        }
        return checks?.verdict == nil ? nil : .checks
    }
}
