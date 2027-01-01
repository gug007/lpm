import WebKit
import XCTest
@testable import LpmMobile

@MainActor
final class TerminalLastOutputTests: XCTestCase {
    private final class Inbox: NSObject, WKScriptMessageHandler {
        var commands: [String] = []
        func userContentController(_ c: WKUserContentController, didReceive msg: WKScriptMessage) {
            commands.append(msg.body as? String ?? "")
        }
    }

    /// The page names the last command once it ends, and hands over its output alone.
    func testTheLastCommandsOutputIsCopied() async throws {
        let inbox = Inbox()
        let config = WKWebViewConfiguration()
        config.userContentController.add(inbox, name: "lastCommand")
        let web = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 300), configuration: config)
        let dir = TerminalWebPool.webDir
        web.loadFileURL(dir.appendingPathComponent("terminal.html"), allowingReadAccessTo: dir)
        for _ in 0..<100 {
            if (try? await web.evaluateJavaScript("typeof window.lpmLastOutput === 'function'")) as? Bool == true { break }
            try await Task.sleep(for: .milliseconds(100))
        }
        let printed = "$ ls\r\n\u{1b}]7703;ls\u{07}a.txt\r\n\u{1b}]7704;0\u{07}"
            + "$ git status\r\n\u{1b}]7703;git status\u{07}On branch main\r\nnothing to commit\r\n\u{1b}]7704;0\u{07}$ "
        _ = try await web.evaluateJavaScript("window.lpmFeed('\(Data(printed.utf8).base64EncodedString())'); 0")
        for _ in 0..<50 where inbox.commands.last != "git status" { try await Task.sleep(for: .milliseconds(50)) }
        XCTAssertEqual(inbox.commands.last, "git status")

        let output = TerminalLastOutput()
        output.web = web
        UIPasteboard.general.string = ""
        output.copy()
        for _ in 0..<50 where UIPasteboard.general.string?.isEmpty != false { try await Task.sleep(for: .milliseconds(50)) }
        XCTAssertEqual(UIPasteboard.general.string, "$ git status\nOn branch main\nnothing to commit")
    }
}
