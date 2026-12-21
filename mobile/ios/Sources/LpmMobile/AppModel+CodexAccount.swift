import Foundation

extension AppModel {
    func wireCodexAccounts(_ c: LpmClient) {
        c.onCodexAccounts = { [weak self] accounts in
            if let accounts { self?.codexAccounts = accounts }
        }
        // A refused choice leaves the menu showing something the Mac never wrote.
        c.onSetCodexAccount = { [weak self] _, error in
            guard let self, let error else { return }
            self.actionError = error
            self.client?.requestProjects()
            self.loadCodexAccounts()
        }
    }

    func loadCodexAccounts() {
        guard client?.hostFeatures.contains(LpmClient.codexAccountsFeature) == true else { return }
        client?.requestCodexAccounts()
    }

    /// Set which login new Codex sessions in a project use: an account's id, ""
    /// for the main login, or nil to follow its parent. The menu shows it at
    /// once; the projects-changed push replaces it with what the Mac wrote.
    func setCodexAccount(_ project: Project, _ account: String?) {
        if let idx = projects.firstIndex(where: { $0.name == project.name }) {
            projects[idx] = projects[idx].withCodexAccount(account)
        }
        Haptics.tap()
        client?.setCodexAccount(project: project.name, account: account)
    }
}
