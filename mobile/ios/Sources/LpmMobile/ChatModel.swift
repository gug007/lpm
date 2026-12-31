import Foundation

/// A model or a level a chat's agent can run on: "Opus", "High".
struct ChatModelOption: Identifiable, Equatable {
    let value: String
    let label: String

    var id: String { value }

    init(_ o: [String: Any]) {
        value = o["value"] as? String ?? ""
        label = o["label"] as? String ?? value
    }
}

/// What a chat's agent runs on, with what the desktop's model menu lists for it: the
/// models it leads with, the ones it folds under More models, and the levels of the
/// one that runs.
struct ChatModel: Equatable {
    let cli: String
    /// Empty while the agent hasn't said.
    let model: String
    let effort: String
    let label: String
    let effortLabel: String
    let models: [ChatModelOption]
    let more: [ChatModelOption]
    let efforts: [ChatModelOption]

    init?(_ o: [String: Any]?) {
        guard let o, let cli = o["cli"] as? String, !cli.isEmpty else { return nil }
        self.cli = cli
        model = o["model"] as? String ?? ""
        effort = o["effort"] as? String ?? ""
        label = o["label"] as? String ?? ""
        effortLabel = o["effortLabel"] as? String ?? ""
        models = Self.options(o["models"])
        more = Self.options(o["more"])
        efforts = Self.options(o["efforts"])
    }

    /// "Fable 5.2 · High".
    var summary: String {
        let said = [label, effortLabel].filter { !$0.isEmpty }
        return said.isEmpty ? "Not reported yet" : said.joined(separator: " · ")
    }

    /// Codex opens its model picker only between turns, and neither agent takes a
    /// command while it asks something.
    func canSwitch(while state: AgentState?) -> Bool {
        state != .needsYou && !(cli == "codex" && state == .working)
    }

    private static func options(_ raw: Any?) -> [ChatModelOption] {
        (raw as? [[String: Any]] ?? []).map(ChatModelOption.init)
    }
}
