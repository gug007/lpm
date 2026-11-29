import Foundation

/// Demo Run after: the waits kept as the Mac keeps them (one per action, a new one
/// taking the old one's place), and what an action can wait for, made from the
/// seed: CI on the project's branch, its agents at work, its other actions running
/// in the background. The demo Mac doesn't watch, so a wait stands until it's
/// ended. Mirrored in the Android demo.
extension DemoServer {
    private static let runAfterKinds: Set<String> = ["ciPassed", "agentFinished", "actionFinished"]

    func registerRunAfterHandlers() {
        register("runAfterList") { [weak self] _ in self?.pushRunAfter() }
        register("runAfterOptions") { [weak self] o in
            guard let self else { return }
            let project = o["project"] as? String ?? ""
            let action = o["action"] as? String ?? ""
            self.pushAfter(0.4) { [weak self] in
                guard let self else { return nil }
                return ["t": "runAfterOptions", "ok": true, "project": project, "action": action,
                        "options": self.runAfterOptions(project, action: action)]
            }
        }
        register("runAfterArm") { [weak self] o in
            guard let self else { return }
            let project = o["project"] as? String ?? ""
            let error = self.armRunAfter(o)
            var reply: [String: Any] = ["t": "runAfterArm", "ok": error == nil, "project": project]
            if let error { reply["error"] = error }
            self.pushAfter(0.2, reply)
            if error == nil { self.pushRunAfter() }
        }
        register("runAfterCancel") { [weak self] o in
            guard let self else { return }
            let project = o["project"] as? String ?? ""
            let action = o["action"] as? String ?? ""
            let before = self.world.runAfterWaits.count
            self.world.runAfterWaits.removeAll { self.same($0, project, action) }
            if self.world.runAfterWaits.count != before { self.pushRunAfter() }
            self.pushAfter(0.2, ["t": "runAfterCancel", "ok": true, "project": project])
        }
    }

    private func same(_ wait: [String: Any], _ project: String, _ action: String) -> Bool {
        wait["project"] as? String == project && wait["action"] as? String == action
    }

    private func pushRunAfter() {
        pushAfter(0.2) { [weak self] in
            self.map { ["t": "runAfter", "waits": $0.world.runAfterWaits] }
        }
    }

    private func armRunAfter(_ o: [String: Any]) -> String? {
        let project = o["project"] as? String ?? ""
        let action = o["action"] as? String ?? ""
        let target = o["target"] as? String ?? ""
        let on = o["on"] as? String ?? ""
        if project.isEmpty || action.isEmpty || target.isEmpty { return "Nothing to wait for." }
        if !Self.runAfterKinds.contains(on) { return "\"\(on)\" isn't something lpm can wait for." }
        let armedAt = o["armedAt"] as? Int ?? 0
        let wait: [String: Any] = [
            "project": project, "action": action, "actionLabel": o["actionLabel"] as? String ?? "",
            "on": on, "target": target, "label": o["label"] as? String ?? "", "chip": o["chip"] as? String ?? "",
            "now": o["now"] as? String ?? "", "inputValues": o["inputValues"] as? [String: String] ?? [:],
            "armedAt": armedAt > 0 ? armedAt : Int(Date().timeIntervalSince1970 * 1000), "state": NSNull(),
        ]
        if let at = world.runAfterWaits.firstIndex(where: { same($0, project, action) }) {
            world.runAfterWaits[at] = wait
        } else {
            world.runAfterWaits.append(wait)
        }
        return nil
    }

    private func runAfterOptions(_ project: String, action: String) -> [[String: Any]] {
        var out: [[String: Any]] = []
        if let ci = ciRunAfterOption(project) { out.append(ci) }
        out += agentRunAfterOptions(project)
        out += actionRunAfterOptions(project, action: action)
        return out
    }

    private func ciRunAfterOption(_ project: String) -> [String: Any]? {
        let branch = world.git[project]?.branch ?? ""
        let reply = demoChecksReply(project)
        let source = (reply["pr"] as? [String: Any]) ?? (reply["commit"] as? [String: Any])
        guard !branch.isEmpty, let checks = source?["checks"] as? [[String: Any]] else { return nil }
        let count = { (state: String) in checks.filter { $0["state"] as? String == state }.count }
        let (failed, pending, passed) = (count("fail"), count("pending"), count("pass"))
        let now: String
        switch (failed, pending, passed) {
        case (0, 0, 0): return nil
        case (0, 0, _): now = "passed"
        case (0, let n, _): now = "\(n) running"
        case (let n, _, _): now = "\(n) failed"
        }
        return ["on": "ciPassed", "target": branch, "label": "CI passes on \(branch)", "chip": "after CI",
                "now": now, "disabled": failed == 0 && pending == 0]
    }

    private func agentRunAfterOptions(_ project: String) -> [[String: Any]] {
        var seen: Set<String> = []
        var out: [[String: Any]] = []
        for entry in world.project(named: project)?.status ?? [] {
            let busy = entry.value == "Running" || entry.value == "Waiting"
            guard busy, !entry.paneID.isEmpty, !seen.contains(entry.paneID) else { continue }
            seen.insert(entry.paneID)
            let short = Self.agentShort(entry.key)
            let title = (world.terminals[project]?.first { $0.id == entry.paneID }?.label ?? "")
                .trimmingCharacters(in: .whitespaces)
            let named = !title.isEmpty && title != short && !title.hasPrefix("\(short) ")
            out.append(["on": "agentFinished", "target": entry.paneID,
                        "label": named ? "\(short) finishes in \(title)" : "\(short) finishes",
                        "chip": "after \(short)", "now": entry.value == "Running" ? "working" : "needs you"])
        }
        return out
    }

    private static func agentShort(_ key: String) -> String {
        let names: [(String, String)] = [("claude_code_", "Claude"), ("codex_", "Codex"), ("gemini_", "Gemini"),
                                         ("cursor_", "Cursor"), ("opencode_", "OpenCode"), ("omp_", "omp")]
        return names.first { key.hasPrefix($0.0) }?.1 ?? "Agent"
    }

    private func actionRunAfterOptions(_ project: String, action: String) -> [[String: Any]] {
        let now = Date().timeIntervalSince1970
        return world.backgroundRuns
            .filter { $0.project == project && $0.action != action && $0.cancelledAt == nil
                && now - $0.startedRef < $0.duration }
            .sorted { $0.startedAt > $1.startedAt }
            .map { run in
                ["on": "actionFinished", "target": run.runId, "action": run.action,
                 "label": "\(run.action) finishes", "chip": "after \(run.action)", "now": "running"]
            }
    }
}
