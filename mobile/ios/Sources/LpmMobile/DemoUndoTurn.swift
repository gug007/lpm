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
        /// The files undone one by one.
        var takenBack: [String] = []
        var undone = false

        /// What undoing the turn puts back.
        var left: [TurnEdit] { edits.filter { !takenBack.contains($0.path) } }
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
        let checkpoints: [String]
        /// The one file taken back.
        var path: String? = nil
        let files: [GitFile]
    }
}

/// Undoing an agent's turn in Demo Mode (`undoTurns`, `undoTurnPlan`, `undoTurn`,
/// `undoTurnRedo`), or one file of it (`undoFilePlan`, `undoFile`): the files it edited go back to how the branch's last commit has
/// them, as the Mac puts back what it saved as the turn started, and the Undo brings
/// them back. The desktop demo's commands/checkpoints.ts.
extension DemoServer {
    private static let turnGone = "lpm no longer keeps the files from before this turn."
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
            if let turn = self.world.turnFiles[o["checkpoint"] as? String ?? ""] {
                reply["ok"] = true
                reply["plan"] = Self.undoPlan(turn.left)
            } else {
                reply["ok"] = false
                reply["error"] = Self.turnGone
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
               let undo = self.demoTakeBack([path], [checkpoint], file: path) {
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
            if let undo = self.demoUndoTurn(o["checkpoint"] as? String ?? "", whole: o["whole"] as? Bool ?? false) {
                reply["ok"] = true
                reply["undo"] = undo
            } else {
                reply["ok"] = false
                reply["error"] = Self.turnGone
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
                if let path = taken.path, let checkpoint = taken.checkpoints.first {
                    self.world.turnFiles[checkpoint]?.takenBack.removeAll { $0 == path }
                }
                self.demoMarkTurns(taken.checkpoints, undone: false)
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

    /// Takes back what the turn from `checkpoint` changed, or with `whole` what every
    /// turn since did too; the id its Undo names, nil when lpm keeps no such turn.
    private func demoUndoTurn(_ checkpoint: String, whole: Bool) -> String? {
        guard let turn = world.turnFiles[checkpoint] else { return nil }
        let checkpoints = whole
            ? demoTurns(turn.terminal).filter { $0.turn.at >= turn.at }.map(\.id)
            : [checkpoint]
        return demoTakeBack(Set(checkpoints.flatMap { world.turnFiles[$0]?.left.map(\.path) ?? [] }), checkpoints)
    }

    /// Takes `paths` back to how they were before the turns from `checkpoints`, or the one
    /// `file` of its turn, which keeps its checkpoint for the others.
    private func demoTakeBack(_ paths: Set<String>, _ checkpoints: [String], file: String? = nil) -> String? {
        guard let first = checkpoints.first, let turn = world.turnFiles[first],
              let project = demoTerminal(turn.terminal)?.project else { return nil }
        var repo = world.git[project]
        let taken = repo?.files.filter { paths.contains($0.path) } ?? []
        repo?.files.removeAll { paths.contains($0.path) }
        world.git[project] = repo
        if let file { world.turnFiles[first]?.takenBack.append(file) }
        demoMarkTurns(checkpoints, undone: world.turnFiles[first]?.left.isEmpty == true || file == nil)
        pushGitChanged(project)
        let undo = "demo-undo-\(world.turnUndoNextId)"
        world.turnUndoNextId += 1
        world.turnUndos[undo] = DemoWorld.TurnUndone(project: project, checkpoints: checkpoints, path: file, files: taken)
        return undo
    }

    private static func undoPlan(_ edits: [DemoWorld.TurnEdit]) -> [String: Any] {
        ["files": edits.count, "applies": true, "later": 0, "headMoved": false, "others": false, "covered": true,
         "list": edits.prefix(6).map { edit in
             var file: [String: Any] = ["path": edit.path, "added": edit.added, "removed": edit.removed]
             if edit.created { file["created"] = true }
             return file
         }]
    }

    /// Takes the turns' checkpoints off their prompts, or puts them back, with the files
    /// undone one by one, as the Mac's next conversation frame does.
    private func demoMarkTurns(_ checkpoints: [String], undone: Bool) {
        for checkpoint in checkpoints {
            guard var turn = world.turnFiles[checkpoint] else { continue }
            turn.undone = undone
            world.turnFiles[checkpoint] = turn
            guard var items = world.conversations[turn.terminal],
                  let at = items.firstIndex(where: { $0["id"] as? String == turn.prompt }) else { continue }
            if undone { items[at]["checkpoint"] = nil } else { items[at]["checkpoint"] = checkpoint }
            items[at]["undoneFiles"] = turn.takenBack.isEmpty ? nil : turn.takenBack
            world.conversations[turn.terminal] = items
            if world.conversationWatches.contains(turn.terminal) {
                push(conversationFrame(turn.terminal, reset: false, items: [items[at]]))
            }
        }
    }
}
