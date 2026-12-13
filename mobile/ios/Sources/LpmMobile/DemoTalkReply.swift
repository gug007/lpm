import Foundation

/// How the demo Mac reads a Talk sentence, in order: a change to the plan the
/// phone shows, a question it answers, a sentence of several plans ("restart
/// storefront then have claude fix the tests in blog"), else one plan. Answers
/// and plans of several only for a phone whose `can` names them. Mirrored in the
/// Android demo.
extension DemoServer {
    func demoTalkReply(_ text: String, can: Set<String>, focus: String, current: [String: Any]?) -> [String: Any] {
        if let current { return demoTalkChange(text, current) }
        let words = text.lowercased()
        if can.contains("answer"), Self.demoTalkQuestion(words) { return demoTalkAnswer(words) }
        let pieces = Self.demoTalkPieces(text)
        if can.contains("parts"), pieces.count > 1 { return demoTalkParts(pieces, focus: focus) }
        return demoTalkPlan(text, focus: focus)
    }

    static func demoTalkHasWord(_ words: String, _ word: String) -> Bool {
        words.range(of: "\\b\(word)\\b", options: .regularExpression) != nil
    }

    static func demoTalkQuestion(_ words: String) -> Bool {
        words.range(of: "^(what|what's|whats|is|are|which|how many|who)\\b|\\?$", options: .regularExpression) != nil
    }

    static func demoTalkPieces(_ text: String) -> [String] {
        guard let then = try? NSRegularExpression(pattern: "\\s*,?\\s*\\b(?:and then|then)\\b\\s*",
                                                  options: .caseInsensitive) else { return [text] }
        let whole = text as NSString
        var pieces: [String] = []
        var start = 0
        for match in then.matches(in: text, range: NSRange(location: 0, length: whole.length)) {
            pieces.append(whole.substring(with: NSRange(location: start, length: match.range.location - start)))
            start = match.range.location + match.range.length
        }
        pieces.append(whole.substring(from: start))
        return pieces.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
    }

    /// "what's running?" from the projects' services, "is the agent done?" from the open agent tabs.
    private func demoTalkAnswer(_ words: String) -> [String: Any] {
        let title: String
        let lines: [String]
        if ["agent", "claude", "codex", "done", "working"].contains(where: { words.contains($0) }) {
            let tabs = demoTalkTabs
            title = tabs.isEmpty ? "No agent is open." : tabs.count == 1 ? "1 agent tab open." : "\(tabs.count) agent tabs open."
            lines = tabs.prefix(8).map { "\($0["label"] as? String ?? "") · \($0["project"] as? String ?? "")" }
        } else {
            let running = world.projects.filter(\.running)
            title = running.isEmpty ? "Nothing is running." : "\(running.count) running."
            lines = running.prefix(8).map { p in
                "\(p.label.isEmpty ? p.name : p.label): \(p.services.filter(\.running).map(\.name).joined(separator: ", "))."
            }
        }
        return ["ok": true, "answer": ["title": title, "lines": lines, "say": ([title] + lines).joined(separator: " ")]]
    }

    private func demoTalkParts(_ pieces: [String], focus: String) -> [String: Any] {
        var parts: [[String: Any]] = []
        for piece in pieces.prefix(4) {
            let one = demoTalkPlan(piece, focus: focus)
            guard one["ok"] as? Bool == true, var plan = one["plan"] as? [String: Any] else { return one }
            plan["candidates"] = one["candidates"] ?? [String]()
            parts.append(plan)
        }
        var plan = Self.demoTalkBlankPlan
        plan["kind"] = "parts"
        plan["parts"] = parts
        return ["ok": true, "plan": plan, "candidates": [String](), "tabs": demoTalkTabs]
    }

    /// "make it a worktree", "use Codex": the plan on screen with where it runs or
    /// its agent changed, a plan of several in each of its new agents.
    private func demoTalkChange(_ text: String, _ current: [String: Any]) -> [String: Any] {
        let words = text.lowercased()
        let place: String? = words.contains("worktree") ? "worktree"
            : Self.demoTalkHasWord(words, "duplicate") || Self.demoTalkHasWord(words, "copy") ? "copy"
            : words.contains("in the project") || Self.demoTalkHasWord(words, "here") ? "here" : nil
        let agent = Self.demoAgentOptions.first { option in
            let id = (option["id"] as? String ?? "").lowercased()
            let label = (option["label"] as? String ?? "").lowercased()
            return (!id.isEmpty && words.contains(id)) || (!label.isEmpty && words.contains(label))
        }?["id"] as? String
        guard place != nil || agent != nil else {
            return ["ok": false, "error": "I didn't catch what to change.", "unsupported": false]
        }
        func changed(_ plan: [String: Any]) -> [String: Any] {
            var plan = plan
            if let place {
                let label = plan["label"] as? String ?? ""
                plan["where"] = place
                plan["label"] = place == "here" ? "" : label.isEmpty ? "talk" : label
            }
            if let agent {
                plan["agent"] = agent
                plan["model"] = nil
                plan["effort"] = nil
            }
            return plan
        }
        var plan = current
        if current["kind"] as? String == "parts" {
            plan["parts"] = (current["parts"] as? [[String: Any]] ?? []).map {
                ($0["kind"] as? String ?? "agent") == "agent" ? changed($0) : $0
            }
        } else {
            plan = changed(current)
        }
        return ["ok": true, "plan": plan, "candidates": [String](), "tabs": demoTalkTabs]
    }
}
