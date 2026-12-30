import Foundation

/// Asking before a project, or one conversation, goes onto an account an
/// organization may pay for, as the desktop does: one tap in a menu shouldn't
/// put personal work on the company's bill.
enum ClaudeOrgQuestion {
    case project(String)
    case conversation
    case session

    func title(_ account: String) -> String {
        switch self {
        case .project(let name): return "Use \(account) for \(name)?"
        case .conversation: return "Continue this conversation on \(account)?"
        case .session: return "Start this session on \(account)?"
        }
    }

    func confirm(_ account: String) -> String {
        switch self {
        case .project, .session: return "Use \(account)"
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

extension ClaudeAccountInfo {
    /// What the row that allows an organization's account says under its name.
    var allowDetail: String {
        [email, "Can be billed to its organization"].filter { !$0.isEmpty }.joined(separator: "\n")
    }
}

extension ClaudeAccounts {
    /// An organization's account that isn't allowed to take turns yet.
    func needsAllowing(_ account: ClaudeAccountInfo) -> Bool {
        account.signedIn && !account.personal && !switching.allowed.contains(account.id)
    }

    /// The accounts among `ids` to ask about before they take turns: not confirmed as
    /// the person's own yet or, where the phone can allow one, an organization's.
    func toConfirm(_ ids: [String], canAllow: Bool) -> [ClaudeAccountInfo] {
        ids.compactMap(account).filter { $0.signedIn && (!$0.confirmed || (canAllow && needsAllowing($0))) }
    }

    /// Whether using `id` in the project is asked about first. An account already
    /// allowed to take turns, or the one the project's sessions run on anyway, is
    /// no news.
    func asksFirst(_ id: String, project: Project?, parent: Project?) -> Bool {
        guard askOrgAccount, let picked = account(id), needsAllowing(picked) else { return false }
        return inUse(project, parent: parent)?.current != id
    }

    /// What a row says under an account's name.
    func detail(_ account: ClaudeAccountInfo, usage: String?) -> String? {
        account.detail(usage: usage, label: label)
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
