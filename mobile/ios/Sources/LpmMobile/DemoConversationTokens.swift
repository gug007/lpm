import Foundation

/// Demo Mode's turn stats and context meter (PROTOCOL.md, TurnStats and
/// ConversationUsage), as the desktop's demo/agents/turnTokens.ts makes them: each
/// prompt names the model that answers it, its tokens grow with each step after it,
/// and every frame says how full the window is.
extension DemoServer {
    /// What a session holds before its first prompt: the system prompt and tools.
    private static let baseContext = 14_000
    /// What Codex counts as its own, out of the meter's reach.
    private static let codexBaseline = 12_000

    /// The model and level a demo tab's turns run on, as its transcript names them.
    func demoTurn(_ id: String) -> [String: Any]? {
        switch demoTerminal(id)?.cli {
        case "claude": return ["model": "claude-fable-5-2", "effort": "high"]
        case "codex": return ["model": "gpt-6.1-sol", "effort": "high"]
        case "opencode": return ["model": "claude-fable-5-2", "effort": "high"]
        default: return nil
        }
    }

    /// Counts the entry just added to `id`'s conversation on its turn's prompt, and
    /// gives the prompt as it is now; nil when there's none to count it on.
    func demoCountStep(_ id: String) -> [String: Any]? {
        guard var items = world.conversations[id], let step = items.last, step["kind"] as? String != "prompt",
              let at = items.lastIndex(where: { $0["kind"] as? String == "prompt" }),
              var turn = items[at]["turn"] as? [String: Any] else { return nil }
        let tokens = turn["tokens"] as? [String: Int] ?? [:]
        turn["tokens"] = Self.demoTokens(tokens, after: step, context: Self.demoContext(items.dropLast()))
        items[at]["turn"] = turn
        world.conversations[id] = items
        return items[at]
    }

    /// The context meter's reading for a demo tab, as the Mac's feed sends it.
    func demoUsage(_ id: String) -> [String: Any]? {
        guard let items = world.conversations[id], !items.isEmpty,
              let cli = demoTerminal(id)?.cli, cli == "claude" || cli == "codex" else { return nil }
        let window = cli == "codex" ? 258_400 : 200_000
        let used = min(Self.demoContext(items[...]), Int((Double(window) * 0.97).rounded()))
        if cli == "codex" {
            let left = Int((Double(window - used) / Double(window - Self.codexBaseline) * 100).rounded())
            return ["used": used, "window": window, "left": min(100, left)]
        }
        let left = Int((Double(window - used) / Double(window) * 100).rounded())
        let cost = items.compactMap { $0["turn"] as? [String: Any] }.reduce(0) { cost, turn in
            guard let tokens = turn["tokens"] as? [String: Int] else { return cost }
            return cost + estimateModelCost(UsageTokens(tokens), turn["model"] as? String ?? "")
        }
        var usage: [String: Any] = ["used": used, "window": window, "left": left]
        if cost > 0 { usage["cost"] = cost }
        return usage
    }

    /// A turn's tokens once `step` is done: each re-reads the conversation from the
    /// cache and writes a little, more for a step with words.
    private static func demoTokens(_ tokens: [String: Int], after step: [String: Any], context: Int) -> [String: Int] {
        let text = (step["text"] as? String ?? "").utf16.count
        let thought = step["what"] as? String == "think"
        let tool = step["kind"] as? String == "tool" && !thought
        let wrote = step["kind"] as? String == "text" ? 220 + Double(text) / 3 : thought ? 480 : 160
        let fresh = tool ? 1_400 : 300
        let output = (tokens["outputTokens"] ?? 0) + Int(wrote.rounded())
        let read = (tokens["cacheReadInputTokens"] ?? 0) + context
        let input = (tokens["inputTokens"] ?? 0) + context + fresh
        return [
            "inputTokens": input, "cachedInputTokens": read, "cacheReadInputTokens": read,
            "cacheCreationInputTokens": (tokens["cacheCreationInputTokens"] ?? 0) + fresh,
            "cacheCreation1hInputTokens": 0, "outputTokens": output, "reasoningTokens": 0,
            "totalTokens": input + output,
        ]
    }

    /// How much of the window a demo conversation fills.
    private static func demoContext(_ items: ArraySlice<[String: Any]>) -> Int {
        var used = Double(baseContext)
        for item in items {
            let text = Double((item["text"] as? String ?? "").utf16.count)
            switch item["kind"] as? String {
            case "prompt": used += 40 + text / 3
            case "text": used += 220 + text / 3
            default: used += 1_560
            }
        }
        return Int(used.rounded())
    }
}
