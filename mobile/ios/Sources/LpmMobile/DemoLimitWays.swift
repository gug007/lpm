import Foundation

/// The limit bar's ways on without another account: Switch to another model, and
/// Continue at the reset with its Cancel (`queuedRemove`), as a Mac takes them.
extension DemoServer {
    func registerLimitWaysHandlers() {
        register("continueWithModel") { [weak self] o in
            guard let self, let id = self.limitWay(o, needs: "switchTo") else { return }
            self.updateTerminal(id) { $0.limitStop = nil }
            self.pushTerminals(holding: id)
            self.demoType(id, "continue")
        }
        register("continueAtReset") { [weak self] o in
            guard let self, let id = self.limitWay(o, needs: "continueAt") else { return }
            guard let stop = self.demoTerminal(id)?.limitStop, stop["continues"] == nil else { return }
            let continues: [String: Any] = ["id": "demo-continue-\(id)", "at": stop["continueAt"] ?? 0]
            self.updateTerminal(id) { $0.limitStop?["continues"] = continues }
            self.pushTerminals(holding: id)
        }
    }

    /// Takes back a continue set for the reset; any other id is a queued prompt's.
    func dropContinue(_ continueId: String) {
        let tab = world.terminals.values.joined().first {
            ($0.limitStop?["continues"] as? [String: Any])?["id"] as? String == continueId
        }
        guard let tab else { return }
        updateTerminal(tab.id) { $0.limitStop?["continues"] = nil }
        pushTerminals(holding: tab.id)
    }

    /// Answers `o` and names its terminal, or refuses one whose stop has no `needs`.
    private func limitWay(_ o: [String: Any], needs: String) -> String? {
        let t = o["t"] as? String ?? "", project = o["project"] as? String ?? "", id = o["id"] as? String ?? ""
        guard let stop = demoTerminal(id)?.limitStop, stop[needs] != nil else {
            push(["t": t, "ok": false, "project": project, "id": id,
                  "error": "That limit is over. Send a message to go on."])
            return nil
        }
        push(["t": t, "ok": true, "project": project, "id": id])
        return id
    }

    private func pushTerminals(holding id: String) {
        guard let project = demoTerminal(id)?.project else { return }
        push(world.terminalsPayload(project))
    }
}

extension DemoWorld {
    /// A second design-system tab, on Work, which ran out of Opus for the week and still
    /// has its other models.
    mutating func seedModelStop(nowMs: Int) {
        let minute = 60_000
        let id = "demo-design-system-claude-2"
        let prompt = "Add dark theme tokens to the palette"
        let said = "The neutral scale has its dark values. The accents come next."
        let stoppedAt = nowMs - 24 * minute
        let resetsAt = nowMs / 1000 + 86 * 3600
        let says = DateFormatter()
        says.locale = Locale(identifier: "en_US_POSIX")
        says.dateFormat = "MMM d, h:mma"
        says.amSymbol = "am"
        says.pmSymbol = "pm"
        var term = Terminal(id: id, label: "Dark theme tokens", project: "design-system", cli: "claude",
                            buffer: "\u{1B}[1m>\u{1B}[0m \(prompt)\r\n\r\n"
                                + "\u{1B}[38;5;153m⏺\u{1B}[0m \(said)\r\n\r\n\u{1B}[1m>\u{1B}[0m ")
        term.scriptStarted = true
        term.scriptFinished = true
        term.claudeAccount = "work"
        term.limitStop = ["kind": "model", "account": "work", "accountLabel": "Work", "model": "Opus",
                          "resetsAt": resetsAt, "switchTo": ["model": "sonnet", "label": "Sonnet"]]
        terminals["design-system", default: []].append(term)
        conversations[id] = [
            ["id": "\(id)/0", "kind": "prompt", "text": prompt, "at": stoppedAt - 4 * minute],
            ["id": "\(id)/1", "kind": "text", "text": said, "at": stoppedAt - 30_000],
            ["id": "\(id)/2", "kind": "notice", "notice": "error",
             "text": "You've hit your weekly Opus limit · resets "
                + says.string(from: Date(timeIntervalSince1970: Double(resetsAt))), "at": stoppedAt],
        ]
    }
}
