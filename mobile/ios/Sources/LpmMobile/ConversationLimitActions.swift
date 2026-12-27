import SwiftUI

/// A failed request's next steps, as the desktop's error card offers them: what can be
/// done on the same account, and Show Terminal. Where it stopped at a usage limit and the
/// tab can move, Continue on the account with the most room comes in its place, or beside
/// it, with the Mac's other accounts.
struct ConversationLimitActions: View {
    struct Instead {
        let label: String
        let run: () -> Void
    }

    @Environment(AppModel.self) private var model
    /// Where the tab can carry on; nil when it can't move.
    let move: ConversationLimitMove?
    /// What can be done on the same account.
    let instead: Instead
    /// It's offered beside an account with room too, and not only without one.
    var always = false
    /// It can go on by itself at the reset, which the limit bar offers when no account has room.
    var resets = false
    let onShowTerminal: () -> Void

    var body: some View {
        FlowLayout(spacing: 12, centered: true) {
            if let move, let offer = move.offer {
                Button("Continue on \(offer.label)") {
                    model.switchTerminalAccount(move.term, to: offer.account, label: offer.label)
                }
                .buttonStyle(.bordered)
                .buttonBorderShape(.capsule)
                .controlSize(.small)
            }
            if resets, let move, move.offer != nil, let stop = model.limitStop(for: move.term) {
                ConversationLimitReset(term: move.term, stop: stop)
            }
            if move?.offer == nil || always {
                Button(instead.label, action: instead.run)
                    .buttonStyle(.bordered)
                    .buttonBorderShape(.capsule)
                    .controlSize(.small)
            }
            if let move {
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
            }
            Button("Show Terminal", action: onShowTerminal)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.secondary)
        }
    }
}
