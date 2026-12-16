import Foundation

/// Asking before a project, or one conversation, goes onto an account an
/// organization may pay for, as the desktop does: one tap in a menu shouldn't
/// put personal work on the company's bill.
enum ClaudeOrgQuestion {
    case project(String)
    case conversation

    func title(_ account: String) -> String {
        switch self {
        case .project(let name): return "Use \(account) for \(name)?"
        case .conversation: return "Continue this conversation on \(account)?"
        }
    }

    func confirm(_ account: String) -> String {
        switch self {
        case .project: return "Use \(account)"
        case .conversation: return "Continue on \(account)"
        }
    }

    static func message(_ account: String) -> String {
        """
        \(account) isn't a personal Pro or Max plan. Its use counts against, and can be billed to, the organization that owns it.

        You can turn this question off on your Mac, in Settings › Accounts & usage.
        """
    }
}

extension ClaudeAccounts {
    /// Whether using `id` in the project is asked about first. An account already
    /// allowed to take turns, or the one the project's sessions run on anyway, is
    /// no news.
    func asksFirst(_ id: String, project: Project?, parent: Project?) -> Bool {
        guard askOrgAccount, let picked = account(id), picked.signedIn, !picked.personal,
              !switching.allowed.contains(id) else { return false }
        return inUse(project, parent: parent)?.current != id
    }

    /// What a row says under an account's name.
    func detail(_ account: ClaudeAccountInfo, usage: String?) -> String? {
        guard account.signedIn else { return "Not signed in" }
        let sameLogin = account.sameAs.map { "Same login as \(label($0))" }
        let parts = [sameLogin, usage].compactMap { $0 }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }
}

extension AppModel {
    /// Runs `use` once it's fine to put `project` on the account, asking first
    /// about one an organization may pay for.
    func askingFirst(_ account: String, in project: Project?, _ question: ClaudeOrgQuestion, use: @escaping () -> Void) {
        guard let accounts = claudeAccounts,
              accounts.asksFirst(account, project: project, parent: project.flatMap { parentProject(of: $0) })
        else { return use() }
        let name = accounts.label(account)
        DispatchQueue.main.async {
            TopAlert.ask(question.title(name), ClaudeOrgQuestion.message(name),
                         confirm: question.confirm(name), then: use)
        }
    }
}
