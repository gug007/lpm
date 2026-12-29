import Foundation

/// An account as the usage rows and cards tell it apart from its tool's others.
protocol UsageAccount {
    var id: String { get }
    /// The name given on the Mac.
    var name: String? { get }
    var signedIn: Bool { get }
    var email: String { get }
    /// The earlier account it shares a login with, whose card shows its usage.
    var sameAs: String? { get }
    /// Its plan, where the readings don't say it: Claude's name only a model.
    var planLabel: String? { get }
}

extension UsageAccount {
    var planLabel: String? { nil }

    /// What a menu row says under the account's name; `label` names another account.
    func detail(usage: String?, label: (String) -> String) -> String? {
        guard signedIn else { return "Not signed in" }
        let sameLogin = sameAs.map { "Same login as \(label($0))" }
        let parts = [sameLogin, usage].compactMap { $0 }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }
}

extension ClaudeAccountInfo: UsageAccount {}

/// The main login's account id, as the Mac names it.
let codexMainLogin = "default"

/// Where the Mac files an account's usage reading: Codex's main login goes by
/// the tool alone.
func limitsKey(_ provider: String, account: String) -> String {
    provider == "codex" && account == codexMainLogin ? provider : "\(provider):\(account)"
}

/// One Codex login the Mac knows: the main login first, then each account
/// added in the Mac's Settings › Accounts & usage › Codex.
struct CodexAccountInfo: Identifiable, UsageAccount {
    let id: String
    let name: String?
    let signedIn: Bool
    let email: String
    let sameAs: String?

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        name = (o["label"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        signedIn = o["signedIn"] as? Bool ?? false
        email = o["email"] as? String ?? ""
        sameAs = (o["sameAs"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    }
}

/// The `codexAccounts` reply.
struct CodexAccounts {
    let accounts: [CodexAccountInfo]

    init(_ o: [String: Any]) {
        accounts = (o["accounts"] as? [[String: Any]] ?? []).map(CodexAccountInfo.init)
    }

    /// The menu appears once an account beyond the main login is added, as on the desktop.
    var hasAdded: Bool { accounts.contains { $0.id != codexMainLogin } }

    /// An id's name; "" is the main login, as a project's YAML writes it.
    func label(_ id: String) -> String {
        if id.isEmpty || id == codexMainLogin {
            return accounts.first { $0.id == codexMainLogin }?.name ?? mainLoginName
        }
        return accounts.first { $0.id == id }?.name ?? "Removed account"
    }

    /// Whether a project's own account is gone from the Mac, so its sessions
    /// start on the main login.
    func isRemoved(_ id: String?) -> Bool {
        guard let id, !id.isEmpty else { return false }
        return !accounts.contains { $0.id == id }
    }

    /// What a row says under an account's name.
    func detail(_ account: CodexAccountInfo, usage: String?) -> String? {
        account.detail(usage: usage, label: label)
    }

    /// The account a project's new sessions use: its own choice, else its
    /// parent's, else the main login, which also stands in for a removed one.
    /// Nil for an SSH project, whose agents run under the far host's login.
    func inUse(_ project: Project, parent: Project?) -> String? {
        if project.isRemote { return nil }
        guard let id = project.codexAccount ?? parent?.codexAccount,
              accounts.contains(where: { $0.id == id }) else { return codexMainLogin }
        return id
    }
}
