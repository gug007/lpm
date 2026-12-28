import Foundation

/// "Run in duplicates" as Send's menu asks for it: the prompt, the files attached to it by
/// their paths on the Mac, how many new copies, and the action and agent of the terminal it
/// was typed for, which the copies run too.
struct DuplicateRun {
    let prompt: String
    var copies = 1
    var files: [String] = []
    var action = ""
    var agent = ""

    /// What is sent for the prompt as edited in the sheet: its files go with it, as Send
    /// sends them, and a blank one sends nothing.
    func body(_ prompt: String) -> String {
        prompt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "" : promptWithFiles(prompt, files)
    }
}

/// A message as it goes out: `text`, then the files attached to it by their paths on the Mac.
func promptWithFiles(_ text: String, _ files: [String]) -> String {
    guard !files.isEmpty else { return text }
    let paths = files.joined(separator: " ")
    if text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return paths }
    return text + (text.hasSuffix(" ") || text.hasSuffix("\n") ? "" : " ") + paths
}

/// Every agent the Mac types a copy's prompt for (the desktop's AI_CLI_OPTIONS).
private let promptAgents = HandoffAgent.all.map(\.cli)

extension Project {
    /// The actions a new copy can run.
    var copyActions: [Action] { actions.flatMap(\.runnableLeaves).filter { $0.app == nil } }

    /// The first action that opens an agent ready for a prompt, `agent` before any other: it
    /// asks nothing and brings no task of its own, which the agent would do first.
    fileprivate func agentAction(preferring agent: String) -> Action? {
        let starts = copyActions.compactMap { action -> (action: Action, agent: String)? in
            guard let cli = action.promptAgent, action.inputs.isEmpty, !action.startsOwnTask(agent: cli),
                  takesPrompt(action.cmd, agent: cli) else { return nil }
            return (action, cli)
        }
        return (starts.first { $0.agent == agent } ?? starts.first)?.action
    }
}

private extension Action {
    /// The agent this action opens, if it opens one.
    var promptAgent: String? { type == "terminal" ? agentCLI(in: cmd, among: promptAgents) : nil }
}

extension DuplicateOptions {
    /// The copies run what `run`'s terminal does: the action it was started from while the
    /// project has it, else an action that opens an agent, else its agent's own command.
    mutating func match(_ run: DuplicateRun, in project: Project) {
        let own = run.action.isEmpty ? nil : project.copyActions.first { $0.name == run.action }
        if let action = own ?? project.agentAction(preferring: run.agent) {
            runMode = .action
            actionName = action.name
        } else {
            runMode = .command
            command = run.agent
        }
    }

    /// The command the copies run when it opens an agent, the only thing a prompt is sent to.
    private func agentCommand(in project: Project) -> (cmd: String, agent: String)? {
        switch runMode {
        case .none: return nil
        case .action:
            guard let action = project.copyActions.first(where: { $0.name == actionName }),
                  let agent = action.promptAgent else { return nil }
            return (action.cmd, agent)
        case .command: return agentCLI(in: command, among: promptAgents).map { (command, $0) }
        }
    }

    /// The agent the copies start, as it's called; nil when they run something else.
    func agentName(in project: Project) -> String? {
        agentCommand(in: project).map { AIRetry.agentName($0.agent) }
    }

    /// Whether what the copies run opens an agent that can be handed a prompt.
    func agentTakesPrompt(in project: Project) -> Bool {
        agentCommand(in: project).map { takesPrompt($0.cmd, agent: $0.agent) } ?? false
    }

    /// These options as the Mac gets them: a prompt nothing would take stays on the phone.
    func sent(in project: Project) -> DuplicateOptions {
        var sent = self
        if !agentTakesPrompt(in: project) {
            sent.prompt = ""
            sent.promptEach = false
        }
        return sent
    }

    /// Whether the copies get the prompt: from the agent they open, or from `run`'s own when
    /// the prompt can't take the place of the task theirs starts on.
    func promptsCopies(of run: DuplicateRun, in project: Project) -> Bool {
        agentTakesPrompt(in: project) || (agentCommand(in: project) != nil && !run.agent.isEmpty)
    }

    /// `run`'s agent when it starts in place of what is picked, which can't be handed the prompt.
    func standIn(for run: DuplicateRun, in project: Project) -> String? {
        guard !run.body(prompt).isEmpty, promptsCopies(of: run, in: project), !agentTakesPrompt(in: project) else { return nil }
        return run.agent
    }

    /// These options as the copies get them: the prompt with `run`'s files, unless nothing
    /// they run would take it. An agent that can't be handed one makes way for `run`'s.
    func forCopies(of run: DuplicateRun, in project: Project) -> DuplicateOptions {
        var copies = self
        copies.prompt = promptsCopies(of: run, in: project) ? run.body(prompt) : ""
        if let agent = standIn(for: run, in: project) {
            copies.runMode = .command
            copies.command = agent
        }
        return copies
    }
}
