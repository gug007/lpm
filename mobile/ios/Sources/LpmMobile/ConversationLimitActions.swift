import SwiftUI

/// A failed request's next steps when it stopped at a usage limit and the tab can move,
/// as the desktop's error card offers them: Continue on the account with the most room
/// (what can be done on the same one when none has any), the Mac's other accounts, and
/// Show Terminal.
struct ConversationLimitActions: View {
    struct Instead {
        let label: String
        let run: () -> Void
    }

    @Environment(AppModel.self) private var model
    let move: ConversationLimitMove
    /// What can be done on the same account.
    let instead: Instead
    /// It's offered beside an account with room too, and not only without one.
    var always = false
    let onShowTerminal: () -> Void

    var body: some View {
        FlowLayout(spacing: 12, centered: true) {
            if let offer = move.offer {
                Button("Continue on \(offer.label)") {
                    model.switchTerminalAccount(move.term, to: offer.account, label: offer.label)
                }
                .buttonStyle(.bordered)
                .buttonBorderShape(.capsule)
                .controlSize(.small)
            }
            if move.offer == nil || always {
                Button(instead.label, action: instead.run)
                    .buttonStyle(.bordered)
                    .buttonBorderShape(.capsule)
                    .controlSize(.small)
            }
            Menu {
                TabClaudeAccountChoices(term: move.term, working: false, accounts: move.accounts)
            } label: {
                HStack(spacing: 3) {
                    Text("Other Account")
                    Image(systemName: "chevron.down")
                        .font(.caption2.weight(.semibold))
                        .accessibilityHidden(true)
                }
                .font(.footnote.weight(.semibold))
                .foregroundStyle(Color.secondary)
            }
            Button("Show Terminal", action: onShowTerminal)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.secondary)
        }
    }
}
