import Foundation

/// A commit that is in without its push (the desktop's `gitPushErrors.ts`): the ways on
/// only push, so it's never committed twice.
extension GitReviewStore {
    func pushAgain(_ project: String, _ repush: GitOpError.Repush) {
        guard !pushing.contains(project), !pulling.contains(project) else { return }
        switch repush {
        case .retry:
            repushes[project] = "Committed and pushed"
            showProgress(project, "Pushing")
            push(project)
        case .pullFirst:
            repushes[project] = "Pulled and pushed"
            showProgress(project, "Pulling, then pushing")
            pull(project)
        }
    }

    /// The pull a push waits on is over: true when that push goes out now.
    func pushAfterPull(_ project: String, pulled: Bool) -> Bool {
        guard repushes[project] != nil, !pushing.contains(project) else { return false }
        guard pulled else {
            endPushAgain(project)
            return false
        }
        push(project)
        return true
    }

    /// What to say once it's pushed; nil for a push of its own.
    @discardableResult
    func endPushAgain(_ project: String) -> String? {
        guard let done = repushes.removeValue(forKey: project) else { return nil }
        if notice[project]?.busy == true { dismissNotice(project) }
        return done
    }

    private func showProgress(_ project: String, _ text: String) {
        dismissNotice(project)
        notice[project] = GitNotice(text: text, busy: true)
    }
}
