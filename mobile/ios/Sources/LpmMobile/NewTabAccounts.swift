import Foundation

/// The accounts an agent's new tab can start on, once there is more than one, as the
/// desktop's launchpad offers them.
struct NewTabAccounts {
    struct Choice: Identifiable {
        let id: String
        let label: String
        let detail: String?
        let limit: AccountLimit?
        let signedIn: Bool
    }

    let tool: String
    /// The one the project's new sessions use.
    let own: String
    let choices: [Choice]

    /// The pick as the Mac has the accounts now: one gone or signed out since is the project's.
    func current(_ picked: SessionAccount?) -> String {
        guard let picked, picked.tool == tool,
              choices.contains(where: { $0.id == picked.id && $0.signedIn }) else { return own }
        return picked.id
    }

    /// What the launch says: nothing for the project's own account.
    func launch(_ picked: SessionAccount?) -> SessionAccount? {
        let id = current(picked)
        return id == own ? nil : SessionAccount(tool: tool, id: id)
    }

    func label(_ id: String) -> String { choices.first { $0.id == id }?.label ?? "" }
}

extension AppModel {
    /// The Mac starts a new tab's agent on the account asked for (`launchAccount`).
    private var canPickLaunchAccount: Bool {
        client?.hostFeatures.contains(LpmClient.launchAccountFeature) == true
    }

    /// Read what the New Tab sheet offers when nothing else has yet.
    func loadLaunchAccounts() {
        guard canPickLaunchAccount else { return }
        if claudeAccounts == nil || usage.snapshot == nil { loadClaudeAccounts() }
        if codexAccounts == nil { loadCodexAccounts() }
    }

    /// Nil for an agent without accounts, with one account alone, and for an SSH project,
    /// whose agents run under its host's login.
    func newTabAccounts(_ agent: String, in project: Project) -> NewTabAccounts? {
        guard canPickLaunchAccount else { return nil }
        let parent = parentProject(of: project)
        switch agent {
        case "claude":
            guard let accounts = claudeAccounts, accounts.hasAdded,
                  let own = accounts.inUse(project, parent: parent)?.current else { return nil }
            return offered(agent, own: own, accounts: accounts.accounts, label: accounts.label)
        case "codex":
            guard let accounts = codexAccounts, accounts.hasAdded,
                  let own = accounts.inUse(project, parent: parent) else { return nil }
            return offered(agent, own: own, accounts: accounts.accounts, label: accounts.label)
        default:
            return nil
        }
    }

    private func offered(_ tool: String, own: String, accounts: [any UsageAccount],
                         label: (String) -> String) -> NewTabAccounts {
        let now = Date().timeIntervalSince1970 * 1000
        return NewTabAccounts(tool: tool, own: own, choices: accounts.map { account in
            let reading = usage.snapshot?.entries[limitsKey(tool, account: account.id)]
            return NewTabAccounts.Choice(id: account.id, label: label(account.id),
                                         detail: account.detail(usage: usageLine(reading, now: now), label: label),
                                         limit: limit(of: account, tool: tool), signedIn: account.signedIn)
        })
    }
}
