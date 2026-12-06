import Foundation

/// Where a prompt lpm typed in came from (PROTOCOL.md, An agent's conversation).
struct PromptOrigin: Equatable {
    enum Via: String { case phone, automation, later, dictated, claude }

    let via: Via
    /// The automation's name, or which Send later: "done", "limit" or "time".
    let name: String?

    init?(_ o: [String: Any]?) {
        guard let o, let via = (o["via"] as? String).flatMap(Via.init) else { return nil }
        self.via = via
        name = (o["name"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    }

    /// What its mark says, as on the desktop.
    var label: String {
        switch via {
        case .phone: return "lpm Link"
        case .automation: return name.map { "Automation · \($0)" } ?? "Automation"
        case .dictated: return "Dictated"
        case .claude: return "From Claude"
        case .later:
            switch name {
            case "done": return "Sent when done"
            case "limit": return "Sent after the limit reset"
            default: return "Sent later"
            }
        }
    }

    var symbol: String {
        switch via {
        case .phone: return "iphone"
        case .automation: return "bolt"
        case .later: return "clock"
        case .dictated: return "mic"
        case .claude: return "cpu"
        }
    }
}
