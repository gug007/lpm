import Foundation

/// A Claude run writing a commit message or PR text that stopped at its
/// account's limit, as the Mac's reply carries it (PROTOCOL.md, Claude limits
/// on AI writing), with the other agents the Mac has.
struct AILimitReply: Hashable {
    let stop: LimitStop
    let agents: [String]

    init?(_ obj: [String: Any]) {
        guard let stop = LimitStop(obj["limit"] as? [String: Any]) else { return nil }
        self.stop = stop
        agents = obj["agents"] as? [String] ?? []
    }

    /// The strip's one button: the account with room, a Claude model the limit
    /// leaves open, or once every account is out, the first other agent.
    func primary(verb: String, pinned: Bool) -> (label: String, retry: AIRetry)? {
        if stop.kind == "model" {
            let other = AIRetry.otherModel(after: stop.model)
            return ("\(verb) with \(other.label)", AIRetry(model: other.value, by: "Claude \(other.label)"))
        }
        if let offer = stop.offer {
            return ("\(verb) on \(offer.label)\(pinned ? " once" : "")", AIRetry(account: offer.account, by: offer.label))
        }
        guard let agent = agents.first else { return nil }
        let name = AIRetry.agentName(agent)
        return ("\(verb) with \(name)", AIRetry(agent: agent, by: name))
    }

    /// The line under the headline.
    func detail(now: Double, pinned: Bool) -> String {
        if stop.kind == "model" { return "This account still works with other models." }
        if let offer = stop.offer, pinned {
            return "This project always uses \(stop.accountLabel). \(offer.label) has room for just this one."
        }
        return stop.detail(now: now)
    }
}

/// How a stopped run is sent again: on another account, or with another agent
/// or Claude model.
struct AIRetry: Hashable {
    var account: String? = nil
    var agent: String? = nil
    var model: String? = nil
    /// Who writes it ("Personal", "Codex").
    let by: String

    static func agentName(_ cli: String) -> String {
        HandoffAgent.all.first { $0.cli == cli }?.name ?? cli
    }

    /// Another Claude model after one model's weekly limit.
    static func otherModel(after model: String?) -> (value: String, label: String) {
        let name = (model ?? "").lowercased()
        return name == "opus" || name == "fable" ? ("sonnet", "Sonnet") : ("opus", "Opus")
    }
}

/// Who wrote a result after its first run stopped at a limit.
struct AIRetried: Hashable {
    let by: String
    let onAccount: Bool

    init(by: String, onAccount: Bool) {
        self.by = by
        self.onAccount = onAccount
    }

    /// The Mac's `retried`, when its settings tried a stopped run again.
    init?(_ o: [String: Any]?) {
        guard let o else { return nil }
        if let label = o["label"] as? String, !label.isEmpty {
            self.init(by: label, onAccount: true)
        } else if let agent = o["agent"] as? String, !agent.isEmpty {
            self.init(by: AIRetry.agentName(agent), onAccount: false)
        } else {
            return nil
        }
    }

    init(_ retry: AIRetry) {
        self.init(by: retry.by, onAccount: retry.account != nil)
    }

    var text: String { "Written \(onAccount ? "on" : "with") \(by)" }
}
