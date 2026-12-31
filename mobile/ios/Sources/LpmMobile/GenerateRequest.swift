import Foundation

/// An agent's `lpm generate` waiting for a yes on the Mac (generate/approval.rs):
/// what it will make, from which prompt, for how much and where it goes. Only from
/// a Mac whose `features` has "generateApproval".
struct GenerateRequest: Identifiable, Equatable {
    let id: String
    let kind: String
    let agent: String
    let project: String
    let prompt: String
    let model: String
    let provider: String
    let details: [String]
    let cost: String
    let cents: Double
    let out: String
    /// The image it changes.
    let source: Source?
    let needsKey: String?
    let keyLabel: String
    let projectGrant: Bool
    let overLimit: Bool
    /// The limit in dollars "Allow up to $5 today" would set.
    let raise: Int?
    let today: String

    struct Source: Equatable {
        let path: String
        /// The path as the project sees it.
        let shown: String
        /// The new image is saved over it.
        let replaced: Bool

        init?(_ o: [String: Any]) {
            guard let path = o["path"] as? String, !path.isEmpty else { return nil }
            self.path = path
            shown = o["shown"] as? String ?? path
            replaced = o["replaced"] as? Bool ?? false
        }

        var line: String { "From \(shown), which \(replaced ? "the new image replaces" : "stays as it is")" }
    }

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty else { return nil }
        self.id = id
        kind = o["kind"] as? String ?? "image"
        agent = o["agent"] as? String ?? ""
        project = o["project"] as? String ?? ""
        prompt = o["prompt"] as? String ?? ""
        model = o["model"] as? String ?? ""
        provider = o["provider"] as? String ?? ""
        details = o["details"] as? [String] ?? []
        cost = o["cost"] as? String ?? ""
        cents = o["cents"] as? Double ?? 0
        out = o["out"] as? String ?? ""
        source = (o["source"] as? [String: Any]).flatMap(Source.init)
        needsKey = (o["needsKey"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        keyLabel = o["keyLabel"] as? String ?? ""
        projectGrant = o["projectGrant"] as? Bool ?? false
        overLimit = o["overLimit"] as? Bool ?? false
        raise = o["raise"] as? Int
        today = o["today"] as? String ?? ""
    }

    var isSpeech: Bool { kind == "speech" }
    var who: String { agent.isEmpty ? "An agent" : agent }
    /// The project's yes is offered only once the key is there, and not past the
    /// limit, where it would change nothing.
    var allowsProject: Bool { projectGrant && needsKey == nil && !overLimit }
    var raisesTo: Int? { needsKey == nil ? raise : nil }

    var title: String {
        if needsKey != nil {
            let article = keyLabel.first.map { "aeiouAEIOU".contains($0) } == true ? "an" : "a"
            return "Add \(article) \(keyLabel) key to make this \(isSpeech ? "audio" : "image")"
        }
        return "\(who) wants to \(isSpeech ? "make audio" : source == nil ? "make an image" : "change an image")"
    }

    /// "Nano Banana 2.1 · Google · 16:9 · about 3¢".
    var facts: String {
        (["\(model) · \(provider)"] + details + [cost]).filter { !$0.isEmpty }.joined(separator: " · ")
    }

    /// `place` is the project as the projects list names it.
    func primaryLabel(place: String) -> String {
        if needsKey != nil { return "Save and continue" }
        return allowsProject ? "Allow in \(place)" : overLimit ? "Just this once" : "Allow"
    }

    /// The decision the primary button sends.
    var primaryDecision: String { allowsProject ? "project" : "once" }

    /// `prompt` as edited here, `key` as typed; the Mac hears of neither when there's
    /// nothing new to say.
    func answer(_ decision: String, prompt: String? = nil, key: String = "") -> GenerateAnswer {
        let edited = prompt?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return GenerateAnswer(id: id, decision: decision,
                              prompt: edited.isEmpty || edited == self.prompt ? nil : edited,
                              key: decision == "deny" ? nil : key.trimmingCharacters(in: .whitespacesAndNewlines))
    }

    static let getKeyURL: [String: URL] = [
        "gemini": URL(string: "https://aistudio.google.com/apikey")!,
        "openai": URL(string: "https://platform.openai.com/api-keys")!,
    ]
}
