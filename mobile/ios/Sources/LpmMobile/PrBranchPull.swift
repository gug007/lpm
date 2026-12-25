import Foundation

/// What came of pulling an updated branch's new commit into its folder on the Mac
/// (`pulled` in `prUpdateBranch`), in the desktop's words (`updatedText`). An older Mac
/// never pulls and doesn't say.
enum PrBranchPull: String {
    case here, changes, unpushed, otherBranch, failed

    /// Nothing to say when the folder is on another branch.
    var text: String? {
        switch self {
        case .here: "The new commit is in this folder too."
        case .changes:
            "This folder has uncommitted changes, so the new commit wasn't pulled. Pull it when you're ready."
        case .unpushed:
            "This folder has commits you haven't pushed, so the new commit wasn't pulled. Pull it when you're ready."
        case .failed: "The new commit couldn't be pulled into this folder. Pull it when you're ready."
        case .otherBranch: nil
        }
    }
}
