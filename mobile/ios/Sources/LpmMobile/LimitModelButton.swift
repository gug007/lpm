import SwiftUI

/// Carries a conversation stopped at one model's limit on with a model that still has
/// room. The bar stays while the Mac switches, so the button says so.
struct LimitModelButton: View {
    /// How long a switch this phone asked for covers the button before the Mac's new
    /// turn takes the bar away.
    private static let switchWait: Duration = .seconds(10)

    let to: LimitStop.SwitchTo
    let action: () -> Void
    @State private var switching = false

    var body: some View {
        LimitBarButton(title: switching ? "Switching model…" : "Switch to \(to.label)") {
            switching = true
            action()
        }
        .disabled(switching)
        .opacity(switching ? 0.5 : 1)
        .task(id: switching) {
            guard switching else { return }
            try? await Task.sleep(for: Self.switchWait)
            switching = false
        }
    }
}
