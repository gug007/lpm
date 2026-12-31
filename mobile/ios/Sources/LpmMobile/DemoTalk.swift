import Foundation

/// Demo answers for the Talk button: a plan read off the sentence's own words,
/// with no AI behind it, and a run that does what the plan says through the
/// demo's own handlers (`duplicate`, `newTerminal`, `in`, `start`, `stop`,
/// `toggleService`, `runAction`, `saveJob`). Mirrored in the Android demo.
extension DemoServer {
    func registerTalkHandlers() {
        register("talkPlan") { [weak self] o in
            guard let self else { return }
            let text = (o["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let focus = (o["focus"] as? [String: Any])?["project"] as? String ?? ""
            var reply = self.demoTalkReply(text, can: Set(o["can"] as? [String] ?? []), focus: focus,
                                           current: o["current"] as? [String: Any])
            reply["t"] = "talkPlan"
            reply["reqId"] = o["reqId"] ?? NSNull()
            self.pushAfter(1.2, reply)
        }
        register("talkRun") { [weak self] o in
            guard let self else { return }
            let plan = o["plan"] as? [String: Any] ?? [:]
            let parts = plan["kind"] as? String == "parts" ? plan["parts"] as? [[String: Any]] ?? [] : [plan]
            var reply: [String: Any] = ["t": "talkRun", "reqId": o["reqId"] ?? NSNull()]
            if let refusal = parts.lazy.compactMap(self.talkRefusal).first {
                reply["ok"] = false
                reply["error"] = refusal
                self.push(reply)
                return
            }
            reply["ok"] = true
            self.push(reply)
            parts.forEach(self.runTalkPart)
        }
    }

    private func runTalkPart(_ plan: [String: Any]) {
        switch plan["kind"] as? String ?? "agent" {
        case "steps": runTalkSteps(plan["steps"] as? [[String: Any]] ?? [])
        case "send": sendTalkPrompt(plan)
        default:
            if plan["when"] as? String == "at" { saveTalkAutomation(plan) } else { startTalkAgent(plan) }
        }
    }

    // MARK: the plan

    var demoTalkTabs: [[String: Any]] {
        world.terminals.keys.sorted().flatMap { world.terminals[$0] ?? [] }.filter { !$0.cli.isEmpty }.map {
            ["key": $0.tabKey ?? $0.id, "project": $0.project, "label": $0.label, "agent": $0.cli]
        }
    }

    /// One sentence, one plan. "here" and "this project" mean the project the
    /// phone has open when the sentence names none.
    func demoTalkPlan(_ text: String, focus: String = "") -> [String: Any] {
        let words = text.lowercased()
        var reply: [String: Any] = ["ok": false, "unsupported": false]
        if text.isEmpty {
            reply["error"] = "Say or type what to do first."
            return reply
        }
        if words.contains("delete") {
            reply["unsupported"] = true
            reply["error"] = "A plan can't delete projects."
            return reply
        }
        let here = Self.demoTalkHasWord(words, "here") || words.contains("this project")
            ? world.projects.first { $0.name == focus } : nil
        let named = world.projects.first { words.contains($0.name.lowercased()) } ?? here
        let tabs = demoTalkTabs
        var plan = Self.demoTalkBlankPlan
        plan["prompt"] = text
        if let named, let steps = demoTalkSteps(words, project: named) {
            plan["kind"] = "steps"
            plan["prompt"] = ""
            plan["steps"] = steps
        } else if let named, words.contains("tell") || words.contains(" agent"),
                  let tab = tabs.first(where: { $0["project"] as? String == named.name }) {
            plan["kind"] = "send"
            plan["project"] = named.name
            plan["agent"] = tab["agent"] ?? ""
            plan["tab"] = tab["key"] ?? ""
            if words.contains("when it's done") || words.contains("when done") || words.contains("after") {
                plan["when"] = "done"
            }
        } else {
            let place = words.contains("worktree") ? "worktree"
                : words.contains("duplicate") || words.contains("copy") ? "copy" : "here"
            plan["where"] = place
            plan["agent"] = words.contains("codex") ? "codex" : words.contains("gemini") ? "gemini" : "claude"
            plan["project"] = named?.name ?? ""
            plan["label"] = place == "here" ? "" : "talk"
            plan.merge(Self.demoTalkTiming(words)) { _, new in new }
        }
        let originals = world.projects.filter { $0.parentName.isEmpty }.map(\.name)
        return ["ok": true, "plan": plan, "tabs": tabs,
                "candidates": plan["kind"] as? String == "agent" && named == nil ? Array(originals.prefix(2)) : []]
    }

    static let demoTalkBlankPlan: [String: Any] = [
        "kind": "agent", "project": "", "where": "here", "agent": "", "prompt": "", "label": "", "tab": "",
        "when": "now", "at": 0, "repeat": "", "steps": [[String: Any]](),
    ]

    /// "start web in saas-app", "run Deploy preview in saas-app".
    private func demoTalkSteps(_ words: String, project: DemoWorld.Project) -> [[String: Any]]? {
        if words.hasPrefix("run "), let action = project.actions.first(where: {
            let label = ($0["label"] as? String ?? "").lowercased()
            return !label.isEmpty && words.contains(label)
        }) {
            return [["do": "action", "project": project.name, "services": [String](),
                     "action": action["name"] as? String ?? "", "label": action["label"] as? String ?? "",
                     "cmd": action["cmd"] as? String ?? "", "page": action["type"] as? String == "app"]]
        }
        guard let verb = ["restart", "start", "stop"].first(where: { words.hasPrefix("\($0) ") }) else { return nil }
        let services = project.services.map(\.name).filter { words.contains($0.lowercased()) }
        return [["do": verb, "project": project.name, "services": services, "action": "", "label": ""]]
    }

    /// "tonight", "tomorrow", "every day", "weekdays", "every week".
    static func demoTalkTiming(_ words: String, now: Date = Date()) -> [String: Any] {
        let repeats = words.contains("weekday") ? "weekdays"
            : words.contains("every day") || words.contains("every morning") || words.contains("daily") ? "daily"
            : words.contains("every week") || words.contains("every monday") ? "weekly" : ""
        let tonight = words.contains("tonight"), tomorrow = words.contains("tomorrow")
        guard !repeats.isEmpty || tonight || tomorrow else { return [:] }
        let cal = Calendar.current
        var at = cal.date(bySettingHour: tonight ? 22 : 9, minute: 0, second: 0, of: now) ?? now
        if tomorrow || at <= now { at = cal.date(byAdding: .day, value: 1, to: at) ?? at }
        return ["when": "at", "at": Int64(at.timeIntervalSince1970 * 1000), "repeat": repeats]
    }

    // MARK: the run

    /// Why the demo Mac won't run a plan, nil when it will.
    private func talkRefusal(_ plan: [String: Any]) -> String? {
        let prompt = (plan["prompt"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        switch plan["kind"] as? String ?? "agent" {
        case "steps":
            let steps = plan["steps"] as? [[String: Any]] ?? []
            if steps.isEmpty { return "The plan has no steps to run." }
            let known = steps.allSatisfy { world.project(named: $0["project"] as? String ?? "") != nil }
            return known ? nil : "That project isn't available."
        case "send":
            if demoTalkTerminal(plan["tab"] as? String ?? "") == nil { return "That agent's tab isn't open anymore." }
            return prompt.isEmpty ? "There's no prompt to send." : nil
        default:
            if world.project(named: plan["project"] as? String ?? "") == nil { return "That project isn't available." }
            if prompt.isEmpty { return "There's no prompt to send." }
            let offered = Self.demoAgentOptions.contains { $0["id"] as? String == plan["agent"] as? String }
            return offered ? nil : "That agent isn't available on this Mac."
        }
    }

    private func demoTalkTerminal(_ key: String) -> DemoWorld.Terminal? {
        world.terminals.values.flatMap { $0 }.first { ($0.tabKey ?? $0.id) == key }
    }

    private func startTalkAgent(_ plan: [String: Any]) {
        let project = plan["project"] as? String ?? ""
        let place = plan["where"] as? String ?? ""
        let tab: [String: Any] = [
            "agent": plan["agent"] as? String ?? "",
            "prompt": (plan["prompt"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines),
        ]
        guard place == "copy" || place == "worktree" else {
            openTalkTab(tab, project: project)
            return
        }
        let label = (plan["label"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { [weak self] in
            guard let self else { return }
            let copy = self.duplicateName(of: project, label: label)
            self.createDuplicate(of: project, named: copy, label: label,
                                 excludeUncommitted: self.world.duplicateExcludeUncommitted,
                                 pullLatest: self.world.duplicatePullLatest, groupName: nil, runCmd: "")
            guard let index = self.world.projectIndex(copy) else { return }
            self.world.projects[index].worktree = place == "worktree"
            self.push(["t": "projects-changed"])
            self.openTalkTab(tab, project: copy)
        }
    }

    private func openTalkTab(_ tab: [String: Any], project: String) {
        demoOpenTab(tab, project: project)
        push(world.terminalsPayload(project))
    }

    /// Typed into the tab as the phone's composer would, at once or after the
    /// agent's turn; a later time waits in Send later, which the demo only keeps.
    private func sendTalkPrompt(_ plan: [String: Any]) {
        guard plan["when"] as? String != "at",
              let terminal = demoTalkTerminal(plan["tab"] as? String ?? "") else { return }
        let prompt = (plan["prompt"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let delay = plan["when"] as? String == "done" ? 1.5 : 0.3
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            self?.receive(Wire.json(["t": "in", "id": terminal.id, "d": prompt + "\r"]))
        }
    }

    private func runTalkSteps(_ steps: [[String: Any]]) {
        for (i, step) in steps.enumerated() {
            DispatchQueue.main.asyncAfter(deadline: .now() + Double(i) * 1.8) { [weak self] in
                self?.runTalkStep(step)
            }
        }
    }

    private func runTalkStep(_ step: [String: Any]) {
        let project = step["project"] as? String ?? ""
        let verb = step["do"] as? String ?? ""
        if verb == "action" {
            receive(Wire.json(["t": "runAction", "project": project, "action": step["action"] as? String ?? ""]))
            return
        }
        let services = step["services"] as? [String] ?? []
        guard !services.isEmpty, let p = world.project(named: project) else {
            if verb != "start" { receive(Wire.json(["t": "stop", "name": project])) }
            if verb != "stop" {
                DispatchQueue.main.asyncAfter(deadline: .now() + (verb == "restart" ? 1.2 : 0)) { [weak self] in
                    self?.receive(Wire.json(["t": "start", "name": project]))
                }
            }
            return
        }
        for name in services {
            let running = p.services.first { $0.name == name }.map { $0.running && !$0.exited } ?? false
            let toggles = verb == "restart" ? (running ? 2 : 1) : (verb == "start") != running ? 1 : 0
            for n in 0..<toggles {
                DispatchQueue.main.asyncAfter(deadline: .now() + Double(n) * 1.2) { [weak self] in
                    self?.receive(Wire.json(["t": "toggleService", "name": project, "service": name]))
                }
            }
        }
    }

    /// A timed new agent becomes an automation of its project, as on the Mac.
    private func saveTalkAutomation(_ plan: [String: Any]) {
        let project = plan["project"] as? String ?? ""
        let at = Date(timeIntervalSince1970: Double((plan["at"] as? NSNumber)?.int64Value ?? 0) / 1000)
        let c = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .weekday], from: at)
        let clock = String(format: "%02d:%02d", c.hour ?? 0, c.minute ?? 0)
        let date = String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
        let weekday = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][(c.weekday ?? 1) - 1]
        var schedule: [String: Any] = ["at": clock]
        switch plan["repeat"] as? String ?? "" {
        case "daily": break
        case "weekdays": schedule["days"] = ["mon", "tue", "wed", "thu", "fri"]
        case "weekly": schedule["days"] = [weekday]
        default: schedule["days"] = [date]
        }
        let prompt = (plan["prompt"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let label = String(prompt.prefix(40))
        var job: [String: Any] = ["label": label, "schedule": schedule,
                                  "run": ["prompt": prompt, "agent": plan["agent"] as? String ?? ""]]
        if let place = plan["where"] as? String, place != "here" {
            job["duplicate"] = place == "worktree" ? ["mode": "worktree"] : true
        }
        let id = "talk-\(Int(Date().timeIntervalSince1970))"
        receive(Wire.json(["t": "saveJob", "id": id, "source": "project", "project": project, "job": job]))
    }
}
