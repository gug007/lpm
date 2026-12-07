import Foundation

/// How a Talk plan reads, from the lists the Mac sent: the projects, the agents
/// and the open tabs it names. The plan sheet and lpm Link on the Watch word it
/// the same way.
struct TalkWording {
    let projects: [Project]
    let agents: [AgentOption]
    let tabs: [TalkTab]

    func projectTitle(_ name: String) -> String {
        projects.first { $0.name == name }.map { $0.label.isEmpty ? $0.name : $0.label } ?? name
    }

    func agentLabel(_ id: String) -> String {
        agents.first { $0.id == id }?.label ?? id
    }

    /// A send plan's tab, as the desktop names it: its project, then its own name.
    func tabTitle(_ key: String) -> String {
        guard let tab = tabs.first(where: { $0.key == key }) else { return "Which agent?" }
        return "\(projectTitle(tab.project)) · \(tab.label.isEmpty ? agentLabel(tab.agent) : tab.label)"
    }

    /// A step's project and what it acts on, as one line.
    func stepLine(_ step: TalkStep) -> String {
        let project = projectTitle(step.project)
        if step.verb == .action { return "\(step.label.isEmpty ? step.action : step.label) · \(project)" }
        return "\(project) · \(step.services.isEmpty ? "every service" : step.services.joined(separator: ", "))"
    }

    /// The line over Approve: what Approve will do when it isn't plain.
    func footnote(_ plan: TalkPlan) -> String {
        if plan.kind == .agent && plan.when == .at {
            return plan.project.isEmpty ? "Saves an automation" : "Saves an automation in \(projectTitle(plan.project))"
        }
        if plan.kind == .send && plan.when == .done { return "Waits for the agent to finish its turn" }
        if plan.kind == .send && plan.when == .at { return "Waits in Send later until then" }
        return "Nothing runs until you approve"
    }

    /// The plan's rows as the sheet shows them, a line each.
    func lines(_ plan: TalkPlan) -> [String] {
        switch plan.kind {
        case .agent:
            let project = plan.project.isEmpty ? "Which project?" : projectTitle(plan.project)
            return ["\(plan.placeTitle) \(project)", "Start \(plan.startLine(agent: agentLabel(plan.agent)))",
                    "When: \(plan.whenText())"]
        case .send:
            return ["Send to \(tabTitle(plan.tab))", "When: \(plan.whenText())"]
        case .steps:
            return plan.steps.map { "\($0.verb.title) \(stepLine($0))" }
        }
    }
}
