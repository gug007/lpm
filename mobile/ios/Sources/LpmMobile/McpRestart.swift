import Foundation

// Which running agents a change to a server reaches, and the button that restarts
// them so they pick it up. The desktop's mcpRestart.ts.

/// An agent running in a tab of the Mac.
struct McpRunningAgent: Equatable {
    let project: String
    let terminal: String
    let agent: McpAgent
    /// On a task, or stopped on a question.
    let midTurn: Bool
}

/// What the agents running a server need before a change to it reaches them.
struct McpRestartOffer: Equatable {
    let text: String
    let label: String

    /// Nil with none running; `uses` is whether they have the server afterwards.
    init?(_ agents: [McpRunningAgent], uses: Bool) {
        guard let first = agents.first else { return nil }
        let busy = agents.filter(\.midTurn).count
        if agents.count == 1 {
            let who = first.agent.label
            let until = uses ? "\(who) uses it once it restarts." : "\(who) runs it until it restarts."
            text = busy == 0 ? until : "\(until) It's working now, so it restarts when it finishes."
            label = "Restart \(who)"
            return
        }
        let who = "\(agents.count) agents"
        let until = uses ? "\(who) use it once they restart." : "\(who) run it until they restart."
        let wait: String
        switch busy {
        case 0: wait = ""
        case agents.count: wait = " They're working now, so each restarts when it finishes."
        case 1: wait = " One is working and restarts when it finishes."
        default: wait = " \(busy) are working and restart when they finish."
        }
        text = until + wait
        label = "Restart \(who)"
    }
}

extension McpServerRow {
    /// The agents its own switch covers, or with `agent` that one's alone, and whether
    /// in every project.
    func switchReaches(_ agent: McpAgent?) -> (agents: [McpAgent], everywhere: Bool) {
        if let agent { return ([agent], true) }
        return (agents.filter { everywhere || !$0.everywhere }.map(\.agent), everywhere)
    }
}

extension AppModel {
    /// Reads the tabs a server's change may reach: this project's, and those of every
    /// project with an agent.
    func loadMcpAgents(_ project: String) {
        if !project.isEmpty, !projects.contains(where: { $0.name == project && $0.hasAgentStatus }) { loadTerminals(project) }
        loadAgentTabTitles()
    }

    /// The agents of these kinds running in `project`, or `everywhere` on the Mac.
    func mcpRunningAgents(_ project: String, _ agents: [McpAgent], everywhere: Bool) -> [McpRunningAgent] {
        projects.filter { everywhere ? !$0.isRemote : $0.name == project }.flatMap { p in
            (terminals[p.name] ?? []).compactMap { tab in
                guard tab.agentRunning, let agent = McpAgent(rawValue: tab.cli), agents.contains(agent) else { return nil }
                return McpRunningAgent(project: p.name, terminal: tab.id, agent: agent, midTurn: p.busyAgents(in: tab.id) > 0)
            }
        }
    }

    /// Nil from a Mac on an older lpm, which restarts only a tab that ended.
    func mcpRestart(_ agents: [McpRunningAgent]) -> (() -> Void)? {
        guard let client, client.hostFeatures.contains(LpmClient.restartAgentFeature) else { return nil }
        return { for a in agents { client.restartAgent(project: a.project, id: a.terminal) } }
    }
}
