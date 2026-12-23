import Foundation

/// A commit as it was asked for: held while the look for secrets runs, and kept
/// while a hook's panel offers it again.
struct PendingCommit: Equatable {
    let message: String
    /// The files that go in whole, and those with only some of their changes.
    let files: [String]
    var picks: [CommitPick] = []
    let push: Bool

    var paths: [String] { files + picks.map(\.path) }

    /// The commit with `path` read again; nil when a tick has no change to go to, as it
    /// would then commit less than was asked.
    func carried(_ path: String, to file: CommitFileChanges?, by carry: CommitPick.Carry) -> PendingCommit? {
        guard let at = picks.firstIndex(where: { $0.path == path }) else { return self }
        guard let next = file.map({ picks[at].carried(to: $0, by: carry) }), !next.lost else { return nil }
        var commit = self
        commit.picks[at] = next.pick
        return commit
    }
}

/// The desktop commit dialog's secret check (useSecretCheck), for the commit
/// sheet: the files going in are scanned first, and anything found holds the
/// commit until each file is left out, a line ignored, or the commit sent anyway.
/// A Mac that can't scan, or a scan that fails, never stops a commit.
extension GitExtrasStore {
    var canScanSecrets: Bool { has(LpmClient.gitScanSecretsFeature) }

    func commit(_ project: String, _ pending: PendingCommit) {
        guard canScanSecrets else { return run(project, pending) }
        findings[project] = nil
        pendingCommits[project] = pending
        scanning.insert(project)
        client?.scanSecrets(project: project, files: pending.files, picks: pending.picks)
        timeout.arm("scan\u{0}" + project, seconds: 45) { [weak self] in
            guard let self, self.scanning.remove(project) != nil,
                  let pending = self.pendingCommits.removeValue(forKey: project) else { return }
            self.run(project, pending)
        }
    }

    func applyScan(_ reply: SecretScanReply) {
        let project = reply.project
        timeout.cancel("scan\u{0}" + project)
        guard scanning.remove(project) != nil, let pending = pendingCommits[project] else { return }
        let ignored = ignoredFindings[project] ?? []
        let open = reply.findings.filter { pending.paths.contains($0.path) && !ignored.contains($0.id) }
        if open.isEmpty {
            pendingCommits[project] = nil
            run(project, pending)
        } else {
            Haptics.warning()
            findings[project] = open
        }
    }

    /// The files the findings are in, which "Leave Out and Commit" takes out.
    func flaggedFiles(_ project: String) -> [String] {
        var paths: [String] = []
        for f in findings[project] ?? [] where !paths.contains(f.path) { paths.append(f.path) }
        return paths
    }

    /// The commit that waits, if it pushes, for the buttons' wording.
    func pendingPushes(_ project: String) -> Bool { pendingCommits[project]?.push ?? false }

    /// Files the waiting commit keeps once the flagged ones are left out.
    func cleanFiles(_ project: String) -> [String] {
        let flagged = Set(flaggedFiles(project))
        return (pendingCommits[project]?.paths ?? []).filter { !flagged.contains($0) }
    }

    func ignore(_ project: String, _ finding: SecretFinding) {
        ignoredFindings[project, default: []].insert(finding.id)
        findings[project]?.removeAll { $0.id == finding.id }
        clearIfDone(project)
    }

    /// One file out of the commit; the sheet drops it from the selection too.
    /// Once nothing is in the way, the next Commit looks again.
    func leaveOut(_ project: String, path: String) {
        findings[project]?.removeAll { $0.path == path }
        clearIfDone(project)
    }

    /// The flagged files out, the rest committed as asked.
    func leaveOutAndCommit(_ project: String) {
        let clean = Set(cleanFiles(project))
        findings[project] = nil
        guard let pending = pendingCommits.removeValue(forKey: project), !clean.isEmpty else { return }
        run(project, PendingCommit(message: pending.message, files: pending.files.filter(clean.contains),
                                   picks: pending.picks.filter { clean.contains($0.path) }, push: pending.push))
    }

    func commitAnyway(_ project: String) {
        findings[project] = nil
        guard let pending = pendingCommits.removeValue(forKey: project) else { return }
        run(project, pending)
    }

    /// Back to the commit as it was, nothing sent.
    func dismissFindings(_ project: String) {
        findings[project] = nil
        pendingCommits[project] = nil
    }

    /// The commit sheet closed: what was waved through is forgotten, as the
    /// desktop forgets it with its dialog.
    func forgetSecrets(_ project: String) {
        dismissFindings(project)
        ignoredFindings[project] = nil
    }

    private func clearIfDone(_ project: String) {
        guard findings[project]?.isEmpty == true else { return }
        dismissFindings(project)
    }

    private func run(_ project: String, _ pending: PendingCommit) {
        model?.git.commit(project, pending)
    }
}
