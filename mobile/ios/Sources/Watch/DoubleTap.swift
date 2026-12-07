import SwiftUI

extension View {
    /// Makes this the button Double Tap presses inside the app (watchOS 11 and
    /// later). Only for a written answer, which opens its field and sends nothing.
    @ViewBuilder
    func doubleTapOpens(_ enabled: Bool) -> some View {
        if #available(watchOS 11.0, *) {
            handGestureShortcut(.primaryAction, isEnabled: enabled)
        } else {
            self
        }
    }
}
