import Foundation

extension AppModel {
    /// What a Fix with … row offers on `project`: its agents, and `actions` where
    /// the Mac takes a prompt with one. Nil until the agents are listed.
    func fixTabs(_ project: String, actions: [Action]) -> [LaunchpadTab]? {
        agentLaunch.options.map {
            launchpadTabs(canPromptActions ? actions : [], project: project, agents: $0, skipOwnTasks: true)
        }
    }

    func fixTabs(_ project: String) -> [LaunchpadTab]? {
        fixTabs(project, actions: projects.first { $0.name == project }?.actions ?? [])
    }

    /// Starts a Fix with … row's pick in a new tab, `prompt` its agent's first
    /// prompt: the bare agent, or `action` with its input `values`. An item run
    /// from a `last-used` split becomes the one it leads with, as on the desktop.
    func startFix(_ project: String, option: LaunchpadOption, action: Action?, values: [String: String] = [:],
                  prompt: String, onSpawn: @escaping (TerminalInfo) -> Void) {
        Haptics.tap()
        if let action, let group = option.group, let key = group.lastUsedKey(running: action) {
            ActionPrimaryMemory.shared.remember(key, project: project, group: group.name)
        }
        withKnownTabs(project) { [weak self] in
            if let action {
                self?.runAction(project, action: action.name, inputValues: values, confirmed: true, prompt: prompt,
                                onSpawn: onSpawn)
            } else {
                self?.newTerminal(project, launch: AgentLaunch(agent: option.agent, prompt: prompt), onSpawn: onSpawn)
            }
        }
    }
}
