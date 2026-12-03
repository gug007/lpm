import SwiftUI

/// A failed request's next steps when it stopped at a usage limit and the tab can move,
/// as the desktop's error card offers them: Continue on the account with the most room
/// (Try Again when none has any), the Mac's other accounts, and Show Terminal.
struct ConversationLimitActions: View {
    @Environment(AppModel.self) private var model
    let move: ConversationLimitMove
    let onTryAgain: () -> Void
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
            } else {
                Button("Try Again", action: onTryAgain)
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
