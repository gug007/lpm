import Foundation

extension DemoWorld {
    /// The simulated Mac's Codex accounts: the main login and one added account.
    struct CodexDemo {
        struct Account {
            var id: String
            var label: String
            var email: String
            var plan: String
        }

        var accounts: [Account] = [
            Account(id: "default", label: "", email: "you@example.com", plan: "Pro"),
            Account(id: "team", label: "Team", email: "you@work.example", plan: "Business"),
        ]
    }
}

/// Demo handlers for the Codex Account menu: the accounts, and setting a
/// project's choice as the Mac would write it.
extension DemoServer {
    func registerCodexAccountHandlers() {
        register("codexAccounts") { [weak self] _ in
            self?.pushAfter(0.2) { [weak self] in self?.codexAccountsPayload() }
        }
        register("setCodexAccount") { [weak self] o in
            guard let self, let project = o["project"] as? String else { return }
            guard let idx = self.world.projectIndex(project) else {
                self.push(["t": "setCodexAccount", "project": project, "ok": false,
                           "error": "That project isn't on this Mac."])
                return
            }
            let account = o["account"] as? String
            let isCopy = !self.world.projects[idx].parentName.isEmpty
            self.world.projects[idx].codexAccount = account == "" && !isCopy ? nil : account
            self.push(["t": "setCodexAccount", "project": project, "ok": true])
            self.pushAfter(0.1) { ["t": "projects-changed"] }
        }
    }

    private func codexAccountsPayload() -> [String: Any] {
        ["t": "codexAccounts",
         "ok": true,
         "accounts": world.codex.accounts.map { a -> [String: Any] in
             var o: [String: Any] = ["id": a.id, "signedIn": true, "email": a.email, "plan": a.plan]
             if !a.label.isEmpty { o["label"] = a.label }
             return o
         }]
    }
}
