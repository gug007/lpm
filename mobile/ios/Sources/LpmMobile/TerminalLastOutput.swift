import UIKit
import WebKit

/// The last command a terminal's shell finished, as its page follows them, and its
/// output to copy. No command while one runs, for an agent, and for a shell that
/// doesn't name its commands.
@Observable @MainActor
final class TerminalLastOutput {
    var command = ""
    @ObservationIgnored weak var web: WKWebView?

    func copy() {
        web?.evaluateJavaScript("window.lpmLastOutput()") { result, _ in
            guard let text = result as? String, !text.isEmpty else { return }
            UIPasteboard.general.string = text
            Haptics.success()
        }
    }
}
