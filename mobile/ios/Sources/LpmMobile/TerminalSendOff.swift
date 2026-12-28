import WebKit

/// Closes a terminal's page once no message is on its way through it. The page types
/// a message, waits for the agent to show it, then presses Enter: closed before that,
/// the message would stay typed in the agent's box.
@MainActor
enum TerminalSendOff {
    /// As long as the page itself holds a message for an agent that is starting and
    /// then loading (submit.js).
    private static let limit: TimeInterval = 75

    static func close(_ web: WKWebView, _ coordinator: WebTerminalView.Coordinator,
                      _ done: @escaping () -> Void) {
        guard coordinator.submitting else { done(); return }
        coordinator.leave()
        let window = web.window
        web.endEditing(true)
        web.isUserInteractionEnabled = false
        web.accessibilityElementsHidden = true
        // Behind the app, as WebKit slows down the timers of a page in no window.
        // Not while SwiftUI is still taking the view out of its own.
        DispatchQueue.main.async {
            if coordinator.submitting { window?.insertSubview(web, at: 0) }
        }
        coordinator.whenDelivered(within: limit) {
            web.removeFromSuperview()
            done()
        }
    }
}
