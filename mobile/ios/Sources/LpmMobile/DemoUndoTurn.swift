import Foundation

extension DemoWorld {
    /// The files a demo turn edited, under lpm's checkpoint of it, as the Mac saves
    /// the files as each turn starts.
    struct TurnFiles {
        let terminal: String
        /// The turn's prompt entry.
        let prompt: String
        /// When the turn started, epoch ms.
        let at: Int
        var edits: [TurnEdit]
        /// The files undone, one by one or with the whole turn.
        var takenBack: [String] = []

        /// What undoing the turn puts back.
        var left: [TurnEdit] { edits.filter { !takenBack.contains($0.path) } }
        var undone: Bool { left.isEmpty }
    }

    /// What a turn did to one file.
    struct TurnEdit {
        let path: String
        var added = 0
        var removed = 0
        var created = false
    }

    /// What an undo took back, for its Undo to put back.
    struct TurnUndone {
        let project: String
        /// The files that went back, by the turn each was of.
        let paths: [String: [String]]
        let files: [GitFile]
    }
}

/// Undoing an agent's turn in Demo Mode (`undoTurns`, `undoTurnPlan`, `undoTurn`,
/// `undoTurnRedo`), or one file of it (`undoFilePlan`, `undoFile`): the files it edited go back to how the branch's last commit has
/// them, as the Mac puts back what it saved as the turn started, and the Undo brings
/// them back. The desktop demo's commands/checkpoints.ts.
extension DemoServer {
    private static let turnGone = "lpm no longer keeps the files from before this turn."
    private static let turnBack = "This turn's files are already back to how they were before it."
    private static let fileBack = "This file is already back to how it was before this turn."

    func registerUndoTurnHandlers() {
        register("undoTurns") { [weak self] o in
            guard let self else { return }
            let terminal = o["terminalId"] as? String ?? ""
            let turns = self.demoTurns(terminal).filter { !$0.turn.undone }.reversed().prefix(20)
                .map { ["id": $0.id, "at": $0.turn.at, "files": $0.turn.left.count] as [String: Any] }
            self.pushAfter(0.3, ["t": "undoTurns", "ok": true, "turns": Array(turns), "reqId": o["reqId"] ?? ""])
        }
        register("undoTurnPlan") { [weak self] o in
            guard let self else { return }
            var reply: [String: Any] = ["t": "undoTurnPlan", "reqId": o["reqId"] ?? ""]
            let checkpoint = o["checkpoint"] as? String ?? "", since = o["since"] as? Bool ?? false
            if let error = self.demoCantUndo(checkpoint, since: since) {
                reply["ok"] = false
                reply["error"] = error
            } else {
                reply["ok"] = true
                reply["plan"] = Self.undoPlan(self.demoReach(checkpoint, since: since).flatMap(\.turn.left), since: since)
            }
            self.pushAfter(0.3, reply)
        }
        register("undoFilePlan") { [weak self] o in
            guard let self else { return }
            var reply: [String: Any] = ["t": "undoFilePlan", "reqId": o["reqId"] ?? ""]
            let turn = self.world.turnFiles[o["checkpoint"] as? String ?? ""]
            if let edit = turn?.left.first(where: { $0.path == o["path"] as? String }) {
                reply["ok"] = true
                reply["plan"] = Self.undoPlan([edit])
            } else {
                reply["ok"] = false
                reply["error"] = turn == nil ? Self.turnGone : Self.fileBack
            }
            self.pushAfter(0.3, reply)
        }
        register("undoFile") { [weak self] o in
            guard let self else { return }
            var reply: [String: Any] = ["t": "undoFile", "reqId": o["reqId"] ?? ""]
            let checkpoint = o["checkpoint"] as? String ?? "", path = o["path"] as? String ?? ""
            if self.world.turnFiles[checkpoint]?.left.contains(where: { $0.path == path }) == true,
               let undo = self.demoTakeBack([checkpoint: [path]]) {
                reply["ok"] = true
                reply["undo"] = undo
            } else {
                reply["ok"] = false
                reply["error"] = self.world.turnFiles[checkpoint] == nil ? Self.turnGone : Self.fileBack
            }
            self.pushAfter(0.6, reply)
        }
        register("undoTurn") { [weak self] o in
            guard let self else { return }
            var reply: [String: Any] = ["t": "undoTurn", "reqId": o["reqId"] ?? ""]
            let checkpoint = o["checkpoint"] as? String ?? "", whole = o["whole"] as? Bool ?? false
            if let error = self.demoCantUndo(checkpoint) {
                reply["ok"] = false
                reply["error"] = error
            } else {
                reply["ok"] = true
                reply["undo"] = self.demoTakeBack(checkpoint, since: whole)
            }
            self.pushAfter(0.6, reply)
        }
        register("undoTurnRedo") { [weak self] o in
            guard let self else { return }
            var reply: [String: Any] = ["t": "undoTurnRedo", "reqId": o["reqId"] ?? ""]
            if let taken = self.world.turnUndos.removeValue(forKey: o["undo"] as? String ?? "") {
                var repo = self.world.git[taken.project]
                for file in taken.files {
                    repo?.files.removeAll { $0.path == file.path }
                    repo?.files.append(file)
                }
                self.world.git[taken.project] = repo
                self.demoMarkTurns(taken.paths, undone: false)
                self.pushGitChanged(taken.project)
                reply["ok"] = true
            } else {
                reply["ok"] = false
                reply["error"] = Self.turnGone
            }
            self.pushAfter(0.6, reply)
        }
    }

    /// Notes a file the turn of `id`'s last prompt edited, `item` being the edit; gives
    /// that prompt when it gained its checkpoint.
    func demoCheckpointTurn(_ id: String, _ item: [String: Any]) -> [String: Any]? {
        guard item["kind"] as? String == "tool", item["what"] as? String == "edit", item["state"] as? String == "done",
              let path = item["path"] as? String, !path.isEmpty,
              var items = world.conversations[id],
              let at = items.lastIndex(where: { $0["kind"] as? String == "prompt" }),
              let prompt = items[at]["id"] as? String else { return nil }
        let checkpoint = "cp-\(prompt)"
        var turn = world.turnFiles[checkpoint]
            ?? DemoWorld.TurnFiles(terminal: id, prompt: prompt, at: items[at]["at"] as? Int ?? 0, edits: [])
        let had = turn.edits.firstIndex { $0.path == path }
        if had == nil { turn.edits.append(DemoWorld.TurnEdit(path: path, created: item["verb"] as? String == "Created")) }
        let edited = had ?? turn.edits.count - 1
        turn.edits[edited].added += item["added"] as? Int ?? 0
        turn.edits[edited].removed += item["removed"] as? Int ?? 0
        world.turnFiles[checkpoint] = turn
        guard !turn.undone, items[at]["checkpoint"] as? String != checkpoint else { return nil }
        items[at]["checkpoint"] = checkpoint
        world.conversations[id] = items
        return items[at]
    }

    /// The tab's turns, oldest first.
    private func demoTurns(_ terminal: String) -> [(id: String, turn: DemoWorld.TurnFiles)] {
        world.turnFiles.filter { $0.value.terminal == terminal }
            .map { (id: $0.key, turn: $0.value) }
            .sorted { $0.turn.at != $1.turn.at ? $0.turn.at < $1.turn.at : $0.id < $1.id }
    }

    /// The turn from `checkpoint` or, with `since`, every one the tab took from it on.
    private func demoReach(_ checkpoint: String, since: Bool) -> [(id: String, turn: DemoWorld.TurnFiles)] {
        guard let turn = world.turnFiles[checkpoint] else { return [] }
        guard since else { return [(id: checkpoint, turn: turn)] }
        return demoTurns(turn.terminal).filter { $0.turn.at >= turn.at }
    }

    private func demoCantUndo(_ checkpoint: String, since: Bool = false) -> String? {
        guard let turn = world.turnFiles[checkpoint] else { return Self.turnGone }
        return turn.undone && !since ? Self.turnBack : nil
    }

    /// Takes back what the turn from `checkpoint` changed, or with `since` what every turn
    /// since did too; the id its Undo names, nil when nothing goes back.
    func demoTakeBack(_ checkpoint: String, since: Bool) -> String? {
        demoTakeBack(Dictionary(uniqueKeysWithValues: demoReach(checkpoint, since: since)
            .map { ($0.id, $0.turn.left.map(\.path)) }))
    }

    /// Takes the files back to how they were before the turn each is named for.
    private func demoTakeBack(_ files: [String: [String]]) -> String? {
        let paths = Set(files.values.joined())
        guard !paths.isEmpty, let first = files.keys.first, let turn = world.turnFiles[first],
              let project = demoTerminal(turn.terminal)?.project else { return nil }
        var repo = world.git[project]
        let taken = repo?.files.filter { paths.contains($0.path) } ?? []
        repo?.files.removeAll { paths.contains($0.path) }
        world.git[project] = repo
        demoMarkTurns(files, undone: true)
        pushGitChanged(project)
        let undo = "demo-undo-\(world.turnUndoNextId)"
        world.turnUndoNextId += 1
        world.turnUndos[undo] = DemoWorld.TurnUndone(project: project, paths: files, files: taken)
        return undo
    }

    private static func undoPlan(_ edits: [DemoWorld.TurnEdit], since: Bool = false) -> [String: Any] {
        var files: [DemoWorld.TurnEdit] = []
        for edit in edits {
            if let had = files.firstIndex(where: { $0.path == edit.path }) {
                files[had].added += edit.added
                files[had].removed += edit.removed
            } else {
                files.append(edit)
            }
        }
        var plan: [String: Any] = [
            "files": files.count, "applies": true, "later": 0, "headMoved": false, "others": false, "covered": true,
            "list": files.prefix(6).map { edit in
                var file: [String: Any] = ["path": edit.path, "added": edit.added, "removed": edit.removed]
                if edit.created { file["created"] = true }
                return file
            },
        ]
        if since { plan["since"] = true }
        return plan
    }

    /// Marks the files on their turns' prompts, or takes the marks away, and a turn's
    /// checkpoint off its prompt once all of it is undone, as the Mac's next conversation
    /// frame does.
    private func demoMarkTurns(_ files: [String: [String]], undone: Bool) {
        for (checkpoint, paths) in files {
            guard var turn = world.turnFiles[checkpoint] else { continue }
            turn.takenBack.removeAll { paths.contains($0) }
            if undone { turn.takenBack += paths }
            world.turnFiles[checkpoint] = turn
            guard var items = world.conversations[turn.terminal],
                  let at = items.firstIndex(where: { $0["id"] as? String == turn.prompt }) else { continue }
            items[at]["checkpoint"] = turn.undone ? nil : checkpoint
            items[at]["undoneFiles"] = turn.takenBack.isEmpty ? nil : turn.takenBack
            world.conversations[turn.terminal] = items
            if world.conversationWatches.contains(turn.terminal) {
                push(conversationFrame(turn.terminal, reset: false, items: [items[at]]))
            }
        }
    }
}
