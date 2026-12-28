import Foundation

/// Looks at copies about to be removed: what only they have, then whether the commits
/// among it have merged.
@Observable @MainActor
final class CopiesCheck {
    /// Removing waits for the look, but not for longer than this.
    static let patience: Duration = .seconds(10)
    /// The Mac asks GitHub or GitLab about each merged copy in turn. Without an answer
    /// by then, their commits are named as only being here.
    private static let lookup: Duration = .seconds(30)

    private(set) var pullRequests: [String: CopyRemoval.PullRequest] = [:]
    private(set) var isDone = false
    private(set) var isOverdue = false

    var holds: Bool { !isDone && !isOverdue }

    func run(_ copies: [Project], in model: AppModel) async {
        pullRequests = [:]
        isDone = false
        isOverdue = false
        for copy in copies {
            model.git.load(copy.name)
            model.loadCopyScripts(copy.name)
        }
        let timer = Task {
            try? await Task.sleep(for: Self.patience)
            if !Task.isCancelled { isOverdue = true }
        }
        defer { timer.cancel() }
        await look(at: copies, in: model)
    }

    private func look(at copies: [Project], in model: AppModel) async {
        // `GitReviewStore.load` gives up by itself, so this always ends.
        await wait { !copies.contains { model.git.loading.contains($0.name) } }
        guard !Task.isCancelled else { return }
        let names = copies.map(\.name).filter {
            guard !model.git.loadFailed.contains($0),
                  let only = model.git.snapshots[$0]?.onlyHere, only.head != nil else { return false }
            return only.headCommits > 0
        }
        let before = model.mergedCopies.answers
        if !names.isEmpty, model.mergedCopies.lookAgain(at: names) {
            for name in names { pullRequests[name] = .asking }
            await wait(atMost: Self.lookup) { model.mergedCopies.answers != before }
            guard !Task.isCancelled else { return }
            let found = model.mergedCopies.answers == before ? [] : model.mergedCopies.copies
            for name in names { pullRequests[name] = .answered(found.first { $0.project == name }) }
        }
        isDone = true
    }

    private func wait(atMost limit: Duration? = nil, until done: () -> Bool) async {
        let start = ContinuousClock.now
        while !done(), !Task.isCancelled, limit.map({ start.duration(to: .now) < $0 }) ?? true {
            try? await Task.sleep(for: .milliseconds(50))
        }
    }
}

extension AppModel {
    /// What's known of a copy about to go. `isChecked` once every copy asked about has
    /// been looked at; `pullRequest` is nil for one that needed none.
    func going(_ copy: Project, pullRequest: CopyRemoval.PullRequest?, isChecked: Bool,
               merged: Bool = false, keepsBranch: Bool = false) -> CopyRemoval.Going {
        CopyRemoval.Going(project: copy, snapshot: git.snapshots[copy.name],
                          checking: git.loading.contains(copy.name) || (!isChecked && pullRequest == nil),
                          cleanup: copyCleanup(copy), original: projectLabel(copy.parentName),
                          pullRequest: pullRequest ?? .unasked, merged: merged, keepsBranch: keepsBranch,
                          failed: git.loadFailed.contains(copy.name))
    }
}
