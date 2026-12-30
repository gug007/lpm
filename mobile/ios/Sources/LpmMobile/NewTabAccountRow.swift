import SwiftUI

/// The account a new tab's agent starts on, for that tab alone.
struct NewTabAccountRow: View {
    @Environment(AppModel.self) private var model
    let project: Project
    let accounts: NewTabAccounts
    @Binding var picked: SessionAccount?

    var body: some View {
        let current = accounts.current(picked)
        Menu {
            Section("Start this session on") {
                ForEach(accounts.choices) { choice in
                    Button { pick(choice.id) } label: {
                        ClaudeChoiceLabel(title: choice.label, subtitle: choice.detail,
                                          on: choice.id == current, limit: choice.limit, explains: true)
                    }
                    .disabled(!choice.signedIn && choice.id != current)
                }
            }
        } label: {
            HStack(spacing: 4) {
                Text("Account").foregroundStyle(Color.primary)
                Spacer(minLength: 8)
                Text(accounts.label(current)).lineLimit(1)
                Image(systemName: "chevron.up.chevron.down").imageScale(.small)
            }
            .contentShape(Rectangle())
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("new-tab-account")
    }

    private func pick(_ id: String) {
        guard accounts.tool == "claude" else { return use(id) }
        model.askingFirst(id, in: project, .session) { use(id) }
    }

    private func use(_ id: String) { picked = SessionAccount(tool: accounts.tool, id: id) }
}
