import Foundation

/// Demo Mode's models: what a Claude or Codex tab runs on (`chatModel`), and pointing it
/// at another model or level (`setChatModel`).
extension DemoServer {
    func registerChatModelHandlers() {
        register("chatModel") { [weak self] o in self?.answerChatModel(o) }
        register("setChatModel") { [weak self] o in
            guard let self else { return }
            let id = o["terminalId"] as? String ?? ""
            let picked = o["model"] as? String ?? "", level = o["effort"] as? String ?? ""
            self.updateTerminal(id) { term in
                guard let list = Self.demoModels[term.cli] else { return }
                if list.contains(where: { $0.value == picked }) { term.model = picked }
                if Self.levels(term.cli).contains(where: { $0.value == level }) {
                    term.effort = level == "ultracode" && term.effort == level ? "high" : level
                }
            }
            self.answerChatModel(o, after: 0.4)
        }
    }

    private func answerChatModel(_ o: [String: Any], after delay: Double = 0) {
        var reply: [String: Any] = ["t": o["t"] ?? "", "reqId": o["reqId"] ?? ""]
        if let model = demoChatModel(o["terminalId"] as? String ?? "") {
            reply["ok"] = true
            reply["model"] = model
        } else {
            reply["ok"] = false
            reply["error"] = "The agent isn't running in this tab."
        }
        delay > 0 ? pushAfter(delay, reply) : push(reply)
    }

    private func demoChatModel(_ id: String) -> [String: Any]? {
        guard let term = demoTerminal(id), let list = Self.demoModels[term.cli], let first = list.first else { return nil }
        let now = list.first { $0.value == term.model } ?? first
        let levels = Self.levels(term.cli)
        let level = levels.first { $0.value == term.effort } ?? levels[2]
        return ["cli": term.cli, "model": now.value, "label": now.name, "effort": level.value, "effortLabel": level.label,
                "models": list.map { ["value": $0.value, "label": $0.value == now.value ? $0.name : $0.label] },
                "more": [] as [[String: Any]],
                "efforts": levels.map { ["value": $0.value, "label": $0.label] }]
    }

    private static let demoModels: [String: [(value: String, label: String, name: String)]] = [
        "claude": [("fable", "Fable", "Fable 5.2"), ("opus", "Opus", "Opus 5.6"),
                   ("sonnet", "Sonnet", "Sonnet 5.6"), ("haiku", "Haiku", "Haiku 5.5")],
        "codex": [("gpt-6.1-sol", "GPT-6.1 Sol", "GPT-6.1 Sol"), ("gpt-6-astra", "GPT-6 Astra", "GPT-6 Astra"),
                  ("gpt-5.5", "GPT-5.5", "GPT-5.5")],
    ]

    private static func levels(_ cli: String) -> [(value: String, label: String)] {
        [("low", "Low"), ("medium", "Medium"), ("high", "High"), ("xhigh", "Extra High")]
            + (cli == "claude" ? [("max", "Max"), ("ultracode", "Ultracode")] : [])
    }
}
