import SwiftUI

/// One choice in a Claude account menu: its title over a detail line, checked
/// when it's the one in use. An account at its limit or close to it says so in a
/// line of its own, which the checked one shows too, as does one that
/// `explains` with its detail what the choice means.
struct ClaudeChoiceLabel: View {
    let title: String
    let subtitle: String?
    let on: Bool
    var limit: AccountLimit?
    var explains = false

    var body: some View {
        if let limit {
            Text(title)
            Text([subtitle, limit.text].compactMap { $0 }.joined(separator: "\n"))
            if on { Image(systemName: "checkmark") } else { limit.menuIcon }
        } else if on, explains {
            Text(title)
            if let subtitle { Text(subtitle) }
            Image(systemName: "checkmark")
        } else if on {
            Label {
                Text(title)
                if let subtitle { Text(subtitle) }
            } icon: {
                Image(systemName: "checkmark")
            }
        } else {
            Text(title)
            if let subtitle { Text(subtitle) }
        }
    }
}
