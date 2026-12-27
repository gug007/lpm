import Foundation

/// `rows` with what is known of their tabs beside the agents' statuses: which fork
/// of a conversation each is, which of the finished ones will start again by
/// themselves, and which of the stopped ones only ran out of their plan. The
/// desktop's withTabFacts (sidebarAgents.ts).
func withTabFacts(_ rows: [ProjectAgentRow], scheduled: [String], forks: [String: Int] = [:],
                  limits: [String: AgentLimit] = [:]) -> [ProjectAgentRow] {
    guard !scheduled.isEmpty || !forks.isEmpty || !limits.isEmpty else { return rows }
    return rows.map { row in
        guard let terminal = row.terminalId else { return row }
        var row = row
        row.fork = forks[terminal]
        row.scheduled = row.state == .done && scheduled.contains(terminal)
        row.limit = row.state == .error ? limits[terminal] : nil
        return row
    }
}

/// A forked session's name without the " · fork 2" it ends in, for where the fork's
/// mark stands in front of it.
func withoutForkSuffix(_ label: String) -> String {
    let suffix = " · fork"
    guard let at = label.range(of: suffix, options: .backwards) else { return label }
    let number = label[at.upperBound...]
    guard number.isEmpty || (number.first == " " && number.count > 1 && number.dropFirst().allSatisfy(\.isNumber)) else {
        return label
    }
    return String(label[..<at.lowerBound])
}

extension ProjectAgentRow {
    /// The name behind its fork mark, or on its own without one.
    var name: String { fork == nil ? title : withoutForkSuffix(title) }

    /// What the end of its row says, spoken.
    func reading(now: Int) -> String? {
        if let limit { return limit.words(now: Double(now)) }
        let word = pause?.shellsLabel ?? (scheduled ? AgentScheduledChip.label : nil)
        let parts = [word, elapsed(now: now)].compactMap { $0 }
        return parts.isEmpty ? nil : parts.joined(separator: ", ")
    }
}

extension TerminalInfo {
    /// The tab's label behind its fork mark, or on its own without one.
    var name: String { fork == nil ? label : withoutForkSuffix(label) }
}

extension AppModel {
    /// A project's rows with what its tabs, once they have loaded, say of them.
    func withTabFacts(_ rows: [ProjectAgentRow], _ project: Project) -> [ProjectAgentRow] {
        let tabs = terminals[project.name] ?? []
        let forks = tabs.compactMap { tab in tab.fork.map { (tab.id, $0) } }
        let limits = tabs.compactMap { tab in AgentLimit(limitStop(for: tab)).map { (tab.id, $0) } }
        return LpmMobile.withTabFacts(rows, scheduled: project.scheduledPanes,
                                      forks: Dictionary(forks, uniquingKeysWith: { first, _ in first }),
                                      limits: Dictionary(limits, uniquingKeysWith: { first, _ in first }))
    }
}
