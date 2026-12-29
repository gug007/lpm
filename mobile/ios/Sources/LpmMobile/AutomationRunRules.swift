import Foundation

/// What the editor knows about where an automation runs. Nil is "not known", which
/// never counts against the job.
struct AutomationRunFacts {
    /// The agent a run with none picked uses.
    var defaultAgent: String?
    /// The actions of the one project it runs in.
    var actions: [Action]?
    /// It still has to name the one project its action belongs to.
    var needsProject = false
}

/// The rules an automation's run has to follow, as the desktop's jobRunProblems.ts
/// has them.
enum AutomationRunRules {
    static let agents: [(id: String, label: String)] = [
        ("claude", "Claude"), ("codex", "Codex"), ("gemini", "Gemini"), ("opencode", "OpenCode"),
    ]

    static func agentLabel(_ id: String) -> String {
        agents.first { $0.id == id }?.label ?? id
    }

    /// "Default · Codex", or "Default" while the agent it stands for isn't known.
    static func defaultLabel(_ agent: String?) -> String {
        agent.map { "Default · \(agentLabel($0))" } ?? "Default"
    }

    /// The default agent where the automation runs. The phone hears only the
    /// paired Mac's, so one that runs on another computer has none known.
    static func defaultAgent(_ here: String?, machines: [String], hereId: String?) -> String? {
        AutomationMachines.listed(machines).allSatisfy { $0 == hereId } ? here : nil
    }

    /// A project's actions; nil while the phone can't tell: it isn't listed, or a
    /// config they come from doesn't load.
    static func actions(of project: Project?) -> [Action]? {
        guard let project, project.configError == nil, project.repoConfigError?.actions != false else { return nil }
        return project.actions
    }

    static func find(_ name: String, in actions: [Action]) -> Action? {
        for action in actions {
            if action.name == name { return action }
            if let child = find(name, in: action.children) { return child }
        }
        return nil
    }

    static func matching(_ projects: [Project], _ query: String) -> [Project] {
        let words = query.split(whereSeparator: \.isWhitespace)
        return projects.filter { project in
            words.allSatisfy { project.label.localizedCaseInsensitiveContains($0) }
        }
    }
}

extension JobEditorDraft {
    /// The agent a read-only prompt would run with full access anyway. The Mac
    /// refuses the pair.
    func agentIgnoringReadOnly(defaultAgent: String?) -> String? {
        guard runMode == "prompt", access == "read" else { return nil }
        let runs = agent.isEmpty ? defaultAgent : agent
        return runs == "opencode" ? runs : nil
    }

    /// The action it names that its project doesn't have.
    func missingAction(in actions: [Action]?) -> String? {
        let name = action.trimmingCharacters(in: .whitespacesAndNewlines)
        guard runMode == "action", !name.isEmpty, let actions else { return nil }
        return AutomationRunRules.find(name, in: actions) == nil ? name : nil
    }

    /// Whether it still runs the action `saved` ran in more than one project, which
    /// only the Mac can set.
    func keepsSharedAction(of saved: JobEditorDraft, everyProject: Bool) -> Bool {
        runMode == "action" && saved.runMode == "action" && action == saved.action
            && targets == saved.targets && (everyProject || targets.count > 1)
    }

    /// Why what it runs can't be saved.
    func runProblem(_ facts: AutomationRunFacts) -> String? {
        func isBlank(_ text: String) -> Bool { text.allSatisfy(\.isWhitespace) }
        switch runMode {
        case "action":
            if isBlank(action) || missingAction(in: facts.actions) != nil { return "Choose an action to run." }
        case "cmd":
            if isBlank(cmd) { return "Enter a command to run." }
        default:
            if isBlank(prompt) { return "Enter a prompt to run." }
            if let agent = agentIgnoringReadOnly(defaultAgent: facts.defaultAgent) {
                return "\(AutomationRunRules.agentLabel(agent)) can't run read only."
            }
        }
        return nil
    }
}

let automationPickADay = "Pick at least one day."

/// Under a prompt whose agent isn't where it runs, as the desktop says it.
func automationMissingAgentNote(_ agent: String, on computer: String?) -> String {
    "\(AutomationRunRules.agentLabel(agent)) isn't installed on \(computer ?? "your computer"), so its runs can't start."
}

/// "Fix CI copy", then "Fix CI copy 2" when there is one already.
func automationCopyName(_ name: String, taken: [String]) -> String {
    let copy = "\(name) copy"
    guard taken.contains(copy) else { return copy }
    var n = 2
    while taken.contains("\(copy) \(n)") { n += 1 }
    return "\(copy) \(n)"
}

extension JobEditorDraft {
    /// "On certain days" with none ticked yet.
    var missesDays: Bool { keptSchedule == nil && scheduleMode == "time" && weekly && days.isEmpty }

    /// The agent its prompt would run with, when that one isn't installed there.
    func missingAgent(among missing: [String], defaultAgent: String?) -> String? {
        guard runMode == "prompt", let runs = agent.isEmpty ? defaultAgent : agent else { return nil }
        return missing.contains(runs) ? runs : nil
    }

    /// Why it can't run in every project; nil when it can, or already does. `on` and
    /// `tracker` are the event's, for a schedule kept from the Mac.
    func everyProjectProblem(on: String, tracker: String) -> String? {
        if everyProject { return nil }
        if runMode == "action" { return "An action belongs to one project" }
        guard keptSchedule?["on"] != nil else { return nil }
        if on == "mailReceived" { return "An email starts one run, not one in each project" }
        if on.hasPrefix("issue"), tracker == "linear" { return "A Linear issue starts one run, not one in each project" }
        return nil
    }
}
