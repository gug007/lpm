import WebKit
import XCTest
@testable import LpmMobile

@MainActor
final class TerminalHandoffTests: XCTestCase {
    private final class Page: WKWebView {
        var dropped = 0
        override func endEditing(_ force: Bool) -> Bool {
            dropped += 1
            return super.endEditing(force)
        }
    }

    /// The terminal stays live under "Active on…" and under the chat: a keyboard left
    /// open there would type into it unseen.
    func testCoveringTheTerminalTakesItsKeyboardAway() async {
        let page = Page(frame: .zero)
        let model = AppModel()
        let terminal = WebTerminalView.Coordinator(model: model, termId: "t1")
        terminal.web = page

        terminal.viewChanged(chat: false, controlled: false)
        terminal.viewChanged(chat: false, controlled: true)
        await settle()
        XCTAssertEqual(page.dropped, 0)

        terminal.viewChanged(chat: false, controlled: false)
        terminal.viewChanged(chat: false, controlled: false)
        await settle()
        XCTAssertEqual(page.dropped, 1)

        terminal.viewChanged(chat: false, controlled: true)
        terminal.viewChanged(chat: true, controlled: true)
        await settle()
        XCTAssertEqual(page.dropped, 2)
    }

    private func settle() async {
        await withCheckedContinuation { done in DispatchQueue.main.async { done.resume() } }
    }
}
