import Foundation

/// What "What needs me" says: the agents waiting on you by name, then how many
/// hit a problem, are working and finished, from what the Agents widget last
/// heard of each Mac.
enum AgentsSpoken {
    /// Named before the rest are only counted.
    private static let named = 3
    /// Older than this, the answer says when it was last heard.
    private static let freshFor = 10 * 60_000

    static func summary(macs: [AgentWidgetMac], label: @escaping (String) -> String, now: Int) -> String {
        guard !macs.isEmpty else { return "Nothing heard from your computer yet. Open lpm to connect it." }
        let rows = AgentWidgetStore.items(macs)
        let names = Dictionary(macs.map { ($0.id, $0.name ?? "") }, uniquingKeysWith: { a, _ in a })
        let manyMacs = macs.filter { !$0.rows.isEmpty }.count > 1
        let name = { (item: AgentWidgetItem) -> String in
            let place = "\(item.row.title) in \(label(item.row.project))"
            guard manyMacs, let mac = names[item.macId], !mac.isEmpty else { return place }
            return "\(place) on \(mac)"
        }
        let of = { (state: AgentState) in rows.filter { $0.row.state == state } }
        var sentences: [String] = []

        let waiting = of(.needsYou)
        if waiting.isEmpty {
            sentences.append(rows.isEmpty ? "Nothing needs you, and no agents are running." : "Nothing needs you.")
        } else {
            let shown = waiting.prefix(named).map(name)
            let rest = waiting.count - shown.count
            let list = rest > 0 ? listed(shown + ["\(rest) more"]) : listed(shown)
            sentences.append("\(list) \(waiting.count == 1 ? "needs" : "need") you.")
        }
        let problems = of(.error)
        if problems.count == 1, let only = problems.first {
            sentences.append("\(name(only)) hit a problem.")
        } else if problems.count > 1 {
            sentences.append("\(problems.count) agents hit a problem.")
        }
        let working = of(.working).count
        if working > 0 {
            sentences.append(working == 1 ? "1 agent is working." : "\(working) agents are working.")
        }
        let done = of(.done).count
        if done > 0 {
            sentences.append(done == 1 ? "1 agent finished." : "\(done) agents finished.")
        }
        if let heard = macs.compactMap(\.seenAt).max(), now - heard > freshFor {
            sentences.append("As of \(ago(now - heard)) ago.")
        }
        return sentences.joined(separator: " ")
    }

    /// "a", "a and b", "a, b and c".
    static func listed(_ parts: [String]) -> String {
        guard parts.count > 1, let last = parts.last else { return parts.first ?? "" }
        return parts.dropLast().joined(separator: ", ") + " and " + last
    }

    /// Words a voice reads well: "25 minutes", "2 hours", "3 days".
    static func ago(_ millis: Int) -> String {
        let minutes = max(1, millis / 60_000)
        if minutes < 60 { return minutes == 1 ? "1 minute" : "\(minutes) minutes" }
        let hours = minutes / 60
        if hours < 24 { return hours == 1 ? "1 hour" : "\(hours) hours" }
        let days = hours / 24
        return days == 1 ? "1 day" : "\(days) days"
    }
}
