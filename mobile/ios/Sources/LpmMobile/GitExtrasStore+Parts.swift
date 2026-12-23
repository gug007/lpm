import Foundation

/// Committing only some of a file's changes: reading what they are, and keeping the
/// ticks on the same changes while the file moves on.
extension GitExtrasStore {
    var canCommitParts: Bool { has(LpmClient.gitCommitPartsFeature) }

    /// The file's changes; nil when it only goes in whole.
    func fileChanges(_ project: String, path: String) async throws -> CommitFileChanges? {
        guard let client else { throw MacRequestError.disconnected }
        return try await partReads.request { client.requestFileParts(project: project, path: path, reqId: $0) }.file
    }

    /// The picked file's diff changed. A running commit reads its files again once it
    /// fails, and knows by then what a hook did to them.
    func followPick(_ project: String, path: String) {
        guard let git = model?.git, git.commitDrafts[project]?.picks[path] != nil,
              !git.committing.contains(project) else { return }
        follow(project) { await $0.reread(project, [path], placed: []) }
    }

    /// A commit didn't go through: its picked files are read again, so it can be sent
    /// again. In the ones a hook reformatted, the ticks go by place.
    func followStopped(_ project: String, hook: CommitHookFailure?) {
        guard let git = model?.git else { return }
        let picked = Set(git.commitDrafts[project]?.picks.keys.map { $0 } ?? [])
            .union(git.stoppedCommits[project]?.picks.map(\.path) ?? [])
        guard !picked.isEmpty else { return }
        follow(project) { await $0.reread(project, picked.sorted(), placed: Set(hook?.changed ?? [])) }
    }

    /// The hook panel's Try Again and Commit Without Hooks: the stopped commit as it
    /// was asked for. One whose ticks were lost goes back to the form, which says so.
    func commitStopped(_ project: String, skipHooks: Bool = false) {
        guard following[project] != nil else { return sendStopped(project, skipHooks: skipHooks) }
        follow(project) { $0.sendStopped(project, skipHooks: skipHooks) }
    }

    private func sendStopped(_ project: String, skipHooks: Bool) {
        guard let git = model?.git, git.hookFailures[project] != nil else { return }
        guard let stopped = git.stoppedCommits[project] else { return git.dismissHookFailure(project) }
        if skipHooks { return git.commitWithoutHooks(project) }
        git.dismissHookFailure(project)
        commit(project, stopped)
    }

    private func follow(_ project: String, _ work: @escaping @MainActor (GitExtrasStore) async -> Void) {
        let before = following[project]
        following[project] = Task { [weak self] in
            await before?.value
            if let self { await work(self) }
        }
    }

    private func reread(_ project: String, _ paths: [String], placed: Set<String>) async {
        for path in paths {
            let file: CommitFileChanges?
            // Out of reach for now: the commit itself checks the file again.
            do { file = try await fileChanges(project, path: path) } catch { continue }
            guard let git = model?.git else { return }
            let carry: CommitPick.Carry = placed.contains(path) ? .place : .text
            git.commitDrafts[project]?.follow(path, file, by: carry)
            guard let stopped = git.stoppedCommits[project], !git.committing.contains(project) else { continue }
            git.stoppedCommits[project] = stopped.carried(path, to: file, by: carry)
        }
    }
}
