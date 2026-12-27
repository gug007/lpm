import Foundation

/// The question before a branch switch changes the files an agent is working on.
struct BusySwitch: Equatable {
    let branch: GitBranch
    let agents: [String]

    /// Nil while nobody works on the project.
    init?(_ branch: GitBranch, in project: Project?) {
        let agents = project?.workingAgentNames ?? []
        guard !agents.isEmpty else { return nil }
        self.branch = branch
        self.agents = agents
    }

    var title: String { "Switch while \(joinedWords(agents)) \(agents.count == 1 ? "is" : "are") working?" }
    var message: String {
        "The files here become those of \(branch.name), and \(agents.count == 1 ? "its" : "their") next edits land there."
    }
}

extension Project {
    /// The agents mid-task here, each named once; a paused one isn't at the files.
    var workingAgentNames: [String] {
        var names: [String] = []
        for entry in statusEntries where AgentState.of(entry.value).isBusy && entry.pause == nil {
            let name = agentProviderLabel(forStatusKey: entry.key)
            if !names.contains(name) { names.append(name) }
        }
        return names
    }
}
