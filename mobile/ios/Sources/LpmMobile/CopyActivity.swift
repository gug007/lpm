import Foundation

/// What removing a copy would stop: agents at work or waiting in it, and running
/// services, in the words of the desktop's delete dialog (copyActivity.ts).
struct CopyActivity: Equatable {
    struct Agent: Equatable {
        let name: String
        let asking: Bool
        let minutes: Int
    }

    let agents: [Agent]
    let services: [String]

    /// Nil when nothing goes on in the copy. `now` in milliseconds.
    init?(_ copy: Project, now: Int) {
        let busy = projectAgentRows(copy, now: now, tabTitles: [:]).filter { row in
            ([row.state] + row.shared).contains { $0 == .working || $0 == .needsYou }
        }
        agents = busy.map { row in
            Agent(name: row.provider, asking: row.state == .needsYou,
                  minutes: max(0, now - (row.since ?? now)) / 60_000)
        }
        let live = copy.liveServiceNames
        services = copy.services.map(\.name).filter(live.contains)
        if agents.isEmpty, services.isEmpty { return nil }
    }

    /// "Claude Code has worked here for 3 min. Removing stops it."
    var text: String {
        var said: [String] = agents.isEmpty ? [] : [agentsText]
        if !services.isEmpty {
            let one = services.count == 1
            said.append("\(one ? "Its service" : "Its services") \(Self.list(services)) \(one ? "is" : "are") running\(agents.isEmpty ? "" : " too").")
        }
        said.append("Removing stops \(agents.count + services.count == 1 ? "it" : "them").")
        return said.joined(separator: " ")
    }

    /// The label on a copy's row where several are removed.
    var label: String? {
        guard !agents.isEmpty else { return nil }
        return agents.contains { !$0.asking } ? "agent working" : "agent needs you"
    }

    private var agentsText: String {
        if agents.count == 1, let agent = agents.first {
            let time = MacKeepAwake.span(agent.minutes)
            if agent.asking {
                return "\(agent.name) \(agent.minutes > 0 ? "has waited \(time)" : "is waiting") for your answer here."
            }
            return agent.minutes > 0 ? "\(agent.name) has worked here for \(time)." : "\(agent.name) is working here."
        }
        let each = agents.map { agent in
            if agent.asking { return "\(agent.name) waiting for your answer" }
            return agent.minutes > 0 ? "\(agent.name) for \(MacKeepAwake.span(agent.minutes))" : agent.name
        }
        return "\(agents.count) agents are at work here: \(Self.list(each))."
    }

    private static func list(_ names: [String]) -> String {
        names.formatted(.list(type: .and).locale(Locale(identifier: "en_US")))
    }
}
