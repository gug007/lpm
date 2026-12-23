import Foundation

/// The last turn's changes, for Changes' Last Turn scope. Their diffs live in the
/// review store under `turnKey(project)`, as the branch's do under `branchKey`.
extension GitExtrasStore {
    nonisolated private static let turnSuffix = "\u{1}turn"

    nonisolated static func turnKey(_ project: String) -> String { project + turnSuffix }

    nonisolated static func turnProject(_ key: String) -> String? {
        key.hasSuffix(turnSuffix) ? String(key.dropLast(turnSuffix.count)) : nil
    }

    var canTurnScope: Bool { has(LpmClient.gitLastTurnFeature) }

    func loadTurn(_ project: String) {
        guard canTurnScope else { return }
        guard !turnLoading.contains(project) else {
            turnAgain.insert(project)
            return
        }
        turnLoading.insert(project)
        turnErrors[project] = nil
        client?.requestTurnFiles(project: project)
        timeout.arm("turn\u{0}" + project, seconds: 30) { [weak self] in
            guard let self, self.turnLoading.remove(project) != nil else { return }
            if !self.turnLoaded.contains(project) {
                self.turnErrors[project] = "Couldn't reach your Mac. Pull to refresh."
            }
        }
    }

    func applyTurnFiles(_ reply: TurnFilesReply) {
        let project = reply.project
        timeout.cancel("turn\u{0}" + project)
        turnLoading.remove(project)
        defer { if turnAgain.remove(project) != nil { loadTurn(project) } }
        if let error = reply.error {
            turnErrors[project] = error
            return
        }
        let before = turns[project]
        turnLoaded.insert(project)
        guard before != reply.turn else { return }
        turns[project] = reply.turn
        model?.git.reconcileDiffs(Self.turnKey(project), keep: Set(reply.turn?.files.map(\.path) ?? [])) { _, _ in
            before?.base != reply.turn?.base || before?.head != reply.turn?.head
        }
    }

    func requestTurnDiffs(_ project: String, paths: [String]) {
        guard let turn = turns[project] else { return }
        client?.requestTurnDiffs(project: project, turn: turn, paths: paths)
    }

    func applyTurnDiffs(_ reply: TurnDiffsReply) {
        guard let git = model?.git else { return }
        let key = Self.turnKey(reply.project)
        let turn = turns[reply.project]
        guard turn?.base == reply.base, turn?.head == reply.head else {
            // The turn went on while these were read: they're asked for again as it is now.
            for entry in reply.entries {
                git.diffLoading.remove(git.diffKey(key, entry.path))
                if turn?.files.contains(where: { $0.path == entry.path }) == true { git.loadDiff(key, path: entry.path) }
            }
            return
        }
        for entry in reply.entries {
            git.applyDiff(key, path: entry.path, result: entry.result, error: entry.error)
        }
    }
}
