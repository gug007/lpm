import SwiftUI

/// A notification's buttons, in its own order: a permission prompt's Deny and
/// Allow side by side, the rest ("Don't ask again" among them) a row each. Double
/// Tap opens the first one that takes words ("Tell Claude…", "Reply") and never
/// presses Allow.
struct AnswerButtons: View {
    let item: WatchItem
    /// The button whose press is on its way.
    let pressed: String?
    let press: (WatchButton) -> Void

    var body: some View {
        let pair = Self.pair(item)
        let rows = item.buttons.filter { $0.id != pair?.deny.id && $0.id != pair?.allow.id }
        let opens = item.buttons.first(where: \.written)?.id
        VStack(spacing: 6) {
            if let pair {
                HStack(spacing: 6) {
                    Button(role: .destructive) { press(pair.deny) } label: { centered(pair.deny) }
                    Button { press(pair.allow) } label: { centered(pair.allow).foregroundStyle(.black) }
                        .buttonStyle(.borderedProminent)
                        .tint(.green)
                }
                .disabled(pressed != nil)
            }
            ForEach(rows) { button in
                Button(role: button.destructive ? .destructive : nil) {
                    press(button)
                } label: {
                    HStack {
                        Text(button.title)
                        Spacer(minLength: 4)
                        if pressed == button.id {
                            ProgressView()
                                .frame(width: 18, height: 18)
                        } else if button.written {
                            Image(systemName: "mic")
                        }
                    }
                }
                .disabled(pressed != nil)
                .doubleTapOpens(button.id == opens)
            }
        }
        .frame(maxWidth: .infinity)
    }

    /// A permission prompt's two buttons that send at once: Deny and Allow, which
    /// come before any other in the prompt's own order.
    static func pair(_ item: WatchItem) -> (deny: WatchButton, allow: WatchButton)? {
        guard item.kind == .permission else { return nil }
        let plain = item.buttons.filter { !$0.written }
        guard plain.count >= 2, let deny = plain.first(where: \.destructive),
              let allow = plain.first(where: { !$0.destructive })
        else { return nil }
        return (deny, allow)
    }

    @ViewBuilder
    private func centered(_ button: WatchButton) -> some View {
        if pressed == button.id {
            ProgressView()
                .frame(width: 18, height: 18)
        } else {
            Text(button.title)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
    }
}
