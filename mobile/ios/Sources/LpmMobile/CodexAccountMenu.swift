import SwiftUI

/// The project menu's "Codex Account" submenu, as on the desktop: which login
/// new Codex sessions in this project use — its parent's (for a copy), the main
/// login, or an account added on the Mac — with each one's usage beside it.
struct CodexAccountMenu: View {
    @Environment(AppModel.self) private var model
    let project: Project

    private var own: String? { project.codexAccount }
    private var isCopy: Bool { project.isDuplicate }

    var body: some View {
        if let accounts = model.codexAccounts, accounts.hasAdded {
            Menu {
                if isCopy {
                    Button { pick(nil) } label: {
                        ClaudeChoiceLabel(title: "Same as parent",
                                          subtitle: accounts.label(model.parentProject(of: project)?.codexAccount ?? ""),
                                          on: own == nil)
                    }
                    Divider()
                }
                ForEach(accounts.accounts) { a in
                    let id = a.id == codexMainLogin ? "" : a.id
                    Button { pick(id) } label: {
                        ClaudeChoiceLabel(title: accounts.label(a.id),
                                          subtitle: accounts.detail(a, usage: usage(a.id)),
                                          on: own == id || (own == nil && !isCopy && id.isEmpty),
                                          limit: model.limit(of: a, tool: "codex"))
                    }
                }
                if accounts.isRemoved(own) {
                    Button {} label: {
                        ClaudeChoiceLabel(title: accounts.label(own ?? ""), subtitle: "Uses main login", on: true)
                    }
                }
            } label: {
                Label {
                    Text("Codex Account")
                    Text(own == nil && isCopy ? "Same as parent" : accounts.label(own ?? ""))
                } icon: {
                    Image(systemName: "person.crop.circle")
                }
            }
        }
    }

    private func usage(_ account: String) -> String? {
        usageLine(model.usage.snapshot?.entries[limitsKey("codex", account: account)],
                  now: Date().timeIntervalSince1970 * 1000)
    }

    /// A project with no parent goes by the main login without a key of its own.
    private func pick(_ id: String?) {
        let next = id == "" && !isCopy ? nil : id
        guard next != own else { return }
        model.setCodexAccount(project, next)
    }
}
