import Foundation

extension AppModel {
    func wireClaudeAccounts(_ c: LpmClient) {
        c.onClaudeAccounts = { [weak self] accounts in
            if let accounts { self?.claudeAccounts = accounts }
        }
        // A refused choice leaves the optimistic menu showing something the Mac
        // never wrote, so re-ask for the list. Either way the pools may have
        // moved, so the accounts are read again too.
        c.onSetClaudeAccount = { [weak self] _, error in
            guard let self else { return }
            if let error {
                self.actionError = error
                self.client?.requestProjects()
            }
            self.client?.requestClaudeAccounts()
        }
    }

    /// The Mac takes the answer that lets an organization's account take turns
    /// (`allowClaudeAccount`).
    var canAllowClaudeAccounts: Bool {
        client?.hostFeatures.contains(LpmClient.allowClaudeAccountFeature) == true
    }

    /// Read the accounts the Claude Account menu lists, and the usage readings
    /// its rows show when none have arrived yet.
    func loadClaudeAccounts() {
        client?.requestClaudeAccounts()
        if usage.snapshot == nil { client?.requestLimits() }
    }

    /// Set which login new Claude sessions in a project use, first confirming
    /// `confirm` as the person's own and letting those of them in `allow` take
    /// turns, and asking before pinning one an organization may pay for. The menu
    /// shows it at once; the projects-changed push replaces it with what the Mac
    /// wrote.
    func setClaudeAccount(_ project: Project, _ choice: ClaudeAccountChoice, confirm: [String] = [], allow: [String] = []) {
        guard case .pin(let id) = choice else {
            return sendClaudeAccount(project, choice, confirm: confirm, allow: allow)
        }
        askingFirst(id.isEmpty ? claudeMainLogin : id, in: project, .project(project.label)) { [weak self] in
            self?.sendClaudeAccount(project, choice, confirm: confirm, allow: allow)
        }
    }

    private func sendClaudeAccount(_ project: Project, _ choice: ClaudeAccountChoice, confirm: [String], allow: [String]) {
        if let idx = projects.firstIndex(where: { $0.name == project.name }) {
            projects[idx] = projects[idx].withClaude(choice.own(isCopy: project.isDuplicate))
        }
        Haptics.tap()
        client?.setClaudeAccount(project: project.name, choice: choice, confirm: confirm, allow: allow)
    }
}
