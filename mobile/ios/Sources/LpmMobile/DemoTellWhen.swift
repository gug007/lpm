import Foundation

/// Demo "Tell Me When It Finishes": a command typed or run by an action holds its
/// plain terminal for a while, as termrun.rs sees one do, and the phone is told
/// when the one it asked about ends, as tell_when.rs words it. Mirrored in the
/// Android demo.
extension DemoServer {
    /// How long the sample tests take: long enough to ask about them and leave.
    static let demoTestSeconds = 20.0

    func registerTellWhenHandlers() {
        register("tellWhen") { [weak self] o in
            guard let self else { return }
            let reply = self.demoTellWhen(o)
            self.pushAfter(0.2, reply)
            self.pushTellWhens()
        }
        register("tellWhenCancel") { [weak self] o in
            guard let self, let id = tellWhenId(o) else { return }
            self.world.tellWhenWaits.removeAll { tellWhenId($0) == id }
            self.pushAfter(0.2, ["t": "tellWhenCancel", "ok": true])
            self.pushTellWhens()
        }
        register("tellWhenList") { [weak self] _ in self?.pushTellWhens() }
    }

    private func demoTellWhen(_ o: [String: Any]) -> [String: Any] {
        let id = tellWhenId(o) ?? ""
        let target = o["runId"] == nil ? "terminal" : "runId"
        var reply: [String: Any] = ["t": "tellWhen", target: id]
        var over: String?
        var name = o["label"] as? String ?? ""
        if target == "runId" {
            guard let run = world.backgroundRuns.first(where: { $0.runId == id }) else {
                return reply.merging(["ok": false, "error": "That action is already over."]) { $1 }
            }
            if name.isEmpty { name = run.label }
            over = demoNews(run, name: name)
            if over == nil {
                let left = run.startedRef + run.duration - Date().timeIntervalSince1970
                pushAfter(max(0, left) + 0.1) { [weak self] in self?.demoTellRun(id) }
            }
        } else {
            guard let run = world.terminalRuns[id], run.run == o["run"] as? String else {
                return reply.merging(["ok": false, "error": "That command is already over."]) { $1 }
            }
            name = run.name
            over = run.over
        }
        reply["ok"] = true
        if let over {
            reply["over"] = true
            reply["body"] = over
        } else {
            world.tellWhenWaits.removeAll { tellWhenId($0) == id }
            world.tellWhenWaits.append(["project": o["project"] as? String ?? "", "name": name, target: id])
        }
        return reply
    }

    private func pushTellWhens() {
        pushAfter(0.2) { [weak self] in
            self.map { ["t": "tellWhens", "waits": $0.world.tellWhenWaits] }
        }
    }

    func pushTerminalRun(_ id: String) {
        var run: Any = NSNull()
        if let at = world.terminalRuns[id], at.over == nil {
            run = ["run": at.run, "name": at.name, "startedAt": at.startedAt] as [String: Any]
        }
        push(["t": "terminalRun", "id": id, "run": run])
    }

    /// Whether a command holds the terminal.
    func demoRunsCommand(_ id: String) -> Bool {
        world.terminalRuns[id].map { $0.over == nil } ?? false
    }

    /// Run a command in a plain terminal: what it prints first, then the rest and
    /// the prompt after `seconds`.
    func demoRunCommand(_ id: String, _ cmd: String, seconds: Double, first: String = "", output: String) {
        world.terminalRunSeq += 1
        let run = "demo-\(world.terminalRunSeq)"
        let name = cmd.split(separator: " ").prefix { !$0.hasPrefix("-") }.prefix(3).joined(separator: " ")
        world.terminalRuns[id] = DemoWorld.TerminalRun(
            run: run, name: name, startedAt: Int(Date().timeIntervalSince1970 * 1000), line: cmd)
        pushTerminalRun(id)
        pushTabCommand(id)
        if !first.isEmpty { emit(id, first) }
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { [weak self] in
            guard let self, self.world.terminalRuns[id]?.run == run, self.demoRunsCommand(id) else { return }
            self.demoWriteToTerminal(id: id, text: output)
            self.demoEndCommand(id, "succeeded", code: 0)
        }
    }

    /// An action's command. An agent's isn't one to tell the end of: it says so itself.
    func demoRunActionCommand(_ id: String, _ cmd: String, project: String) {
        let output = commandOutput(cmd: cmd, project: project)
        let agents = Self.demoAgentOptions.compactMap { $0["id"] as? String }
        guard agentCLI(in: cmd, among: agents) == nil else {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
                self?.demoWriteToTerminal(id: id, text: output)
            }
            return
        }
        demoRunCommand(id, cmd, seconds: cmd.lowercased().contains("test") ? Self.demoTestSeconds : 1, output: output)
    }

    /// Ctrl-C.
    func demoInterruptCommand(_ id: String) {
        guard let term = demoTerminal(id) else { return }
        emit(id, "^C\r\n" + shellPrompt(term.project))
        demoEndCommand(id, "was stopped", code: 130)
    }

    /// Its tab's row says what runs in it.
    private func pushTabCommand(_ id: String) {
        guard let term = demoTerminal(id) else { return }
        push(world.terminalsPayload(term.project))
    }

    private func demoEndCommand(_ id: String, _ how: String, code: Int) {
        guard let run = world.terminalRuns[id], let term = demoTerminal(id) else { return }
        let took = Int(Date().timeIntervalSince1970 * 1000) - run.startedAt
        let body = Self.demoTold(run.name, how, seconds: took / 1000)
        world.terminalRuns[id]?.over = body
        world.terminalRuns[id]?.end = (code, run.startedAt + took)
        pushTerminalRun(id)
        pushTabCommand(id)
        demoTell(id, project: term.project, body: body, terminal: true)
    }

    /// The tab was closed or the action stopped from this phone, which needs no telling.
    func demoForgetCommand(_ id: String) {
        world.terminalRuns[id] = nil
        let before = world.tellWhenWaits.count
        world.tellWhenWaits.removeAll { tellWhenId($0) == id }
        if world.tellWhenWaits.count != before { pushTellWhens() }
    }

    /// A background run's end, if it's still waited on.
    private func demoTellRun(_ runId: String) -> [String: Any]? {
        guard let wait = world.tellWhenWaits.first(where: { $0["runId"] as? String == runId }),
              let run = world.backgroundRuns.first(where: { $0.runId == runId }),
              let body = demoNews(run, name: wait["name"] as? String ?? "") else { return nil }
        demoTell(runId, project: run.project, body: body, terminal: false)
        return nil
    }

    private func demoNews(_ run: DemoWorld.BgRun, name: String) -> String? {
        let now = Date().timeIntervalSince1970
        if let stopped = run.cancelledAt {
            return Self.demoTold(name, "was stopped", seconds: Int(stopped - run.startedRef))
        }
        guard now - run.startedRef >= run.duration else { return nil }
        return run.testsFailed
            ? Self.demoTold(name, "failed", seconds: Int(run.duration), why: ": exit code 1")
            : Self.demoTold(name, "succeeded", seconds: Int(run.duration))
    }

    private func demoTell(_ id: String, project: String, body: String, terminal: Bool) {
        guard world.tellWhenWaits.contains(where: { tellWhenId($0) == id }) else { return }
        world.tellWhenWaits.removeAll { tellWhenId($0) == id }
        push(["t": "tellWhens", "waits": world.tellWhenWaits])
        push(["t": "tellWhenDone", "project": project, "title": world.project(named: project)?.label ?? project,
              "body": body, "ts": Int(Date().timeIntervalSince1970 * 1000), "tab": terminal,
              terminal ? "terminal" : "runId": id])
    }

    private static func demoTold(_ name: String, _ how: String, seconds: Int, why: String = "") -> String {
        guard seconds > 0 else { return "\(name) \(how)\(why)." }
        let took = seconds < 60 ? "\(seconds)s" : "\(seconds / 60)m\(seconds % 60 == 0 ? "" : " \(seconds % 60)s")"
        return "\(name) \(how) after \(took)\(why)."
    }
}

extension DemoWorld {
    /// What a tab's entry says of its command.
    func ranDict(_ t: Terminal) -> [String: Any]? {
        guard t.cli.isEmpty, let run = terminalRuns[t.id] else { return nil }
        let line = t.label == run.name ? "" : run.line
        if let end = run.end { return ["line": line, "code": end.code, "at": end.at] }
        return ["line": line, "since": run.startedAt]
    }
}
