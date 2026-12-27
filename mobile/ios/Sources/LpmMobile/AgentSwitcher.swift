import Foundation

/// An agent the chat title switches to: a row under one of the live Mac's
/// projects, on a tab that can be opened.
struct SwitchableAgent: Identifiable, Equatable {
    let project: String
    let projectLabel: String
    let terminalId: String
    let row: ProjectAgentRow

    var id: String { "\(project)\n\(terminalId)" }

    func isOn(project: String, terminal: String) -> Bool {
        self.project == project && terminalId == terminal
    }

    /// The project, then how long the agent has been at it, as its row in the list
    /// reads: what a paused one waits on, or when a limit resets, instead.
    func detail(now: Int) -> String {
        if let pause = row.pause { return "\(projectLabel) · \(AgentPause.label) · \(pause.shellsLabel)" }
        if let limit = row.limit { return "\(projectLabel) · \(limit.words(now: Double(now)))" }
        guard let elapsed = row.elapsed(now: now) else { return projectLabel }
        return "\(projectLabel) · \(elapsed)"
    }
}

/// The title's menu lists agents by what they need from you: waiting on you first,
/// then a problem, work going on, and what's finished.
struct AgentSwitchGroup: Identifiable, Equatable {
    let title: String
    let agents: [SwitchableAgent]

    var id: String { title }
}

enum AgentSwitcher {
    struct Listed {
        let project: String
        let label: String
        let rows: [ProjectAgentRow]
    }

    private static let order: [AgentState] = [.needsYou, .error, .working]

    static func groups(_ projects: [Listed]) -> [AgentSwitchGroup] {
        let agents = projects.flatMap { listed in
            listed.rows.compactMap { row in
                row.terminalId.map {
                    SwitchableAgent(project: listed.project, projectLabel: listed.label, terminalId: $0, row: row)
                }
            }
        }
        var groups = order.compactMap { state -> AgentSwitchGroup? in
            let members = agents.filter { $0.row.state == state }
            return members.isEmpty ? nil : AgentSwitchGroup(title: state.label, agents: members)
        }
        let rest = agents.filter { !order.contains($0.row.state) }
        if !rest.isEmpty { groups.append(AgentSwitchGroup(title: AgentState.done.label, agents: rest)) }
        return groups
    }

    /// The agent `by` places after the one on `terminal` in the menu's order, going
    /// round at the ends; from a tab the menu doesn't list, the first or the last.
    static func step(_ groups: [AgentSwitchGroup], from terminal: String, project: String,
                     by offset: Int) -> SwitchableAgent? {
        let agents = groups.flatMap(\.agents)
        guard !agents.isEmpty else { return nil }
        guard let index = agents.firstIndex(where: { $0.isOn(project: project, terminal: terminal) }) else {
            return offset > 0 ? agents.first : agents.last
        }
        let next = agents[((index + offset) % agents.count + agents.count) % agents.count]
        return next.isOn(project: project, terminal: terminal) ? nil : next
    }
}

extension AppModel {
    /// Whether the live Mac has an agent on a tab other than `terminal`: all the
    /// title needs to offer its menu, without building the menu on every redraw.
    func hasOtherAgent(than terminal: String, in project: String) -> Bool {
        guard !isVisit, projectsLoaded else { return false }
        return projects.contains { p in
            (p.statusEntries + p.seenEntries).contains {
                !$0.paneID.isEmpty && !(p.name == project && $0.paneID == terminal)
            }
        }
    }

    /// The live Mac's agents, grouped as the chat title's menu lists them, the
    /// projects in the list's order. Another machine's tabs open in a visit of their
    /// own, so a visit lists none.
    var agentSwitchGroups: [AgentSwitchGroup] {
        guard !isVisit, projectsLoaded else { return [] }
        let now = Int(Date().timeIntervalSince1970 * 1000)
        let titles = agentTabTitles
        let listed = projectsInListOrder.filter(\.hasAgentStatus).map { project in
            AgentSwitcher.Listed(project: project.name, label: project.label.isEmpty ? project.name : project.label,
                                 rows: listedAgentRows(project, now: now, tabTitles: titles[project.name] ?? [:]))
        }
        return AgentSwitcher.groups(listed)
    }

    /// Opens an agent's tab the way a tap on its notification does: over its project.
    func openSwitchedAgent(_ agent: SwitchableAgent) {
        pendingNotificationTarget = NotificationOpenTarget(serverId: nil, project: agent.project,
                                                           terminal: agent.terminalId)
    }

    /// Pinned projects first, then the list's own order.
    private var projectsInListOrder: [Project] {
        var seen = Set<String>()
        var ordered: [Project] = []
        func add(_ project: Project) {
            if seen.insert(project.name).inserted { ordered.append(project) }
        }
        pinnedProjects.forEach(add)
        for item in sidebarItems {
            switch item {
            case .project(let row): add(row.project)
            case .folder(_, let members): members.forEach { add($0.project) }
            case .machine: break
            }
        }
        projects.forEach(add)
        return ordered
    }
}
