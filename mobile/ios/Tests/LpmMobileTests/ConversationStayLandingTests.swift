import SwiftUI
import XCTest
@testable import LpmMobile

/// Where the reader of a chat is once they send a prompt from up in it.
@MainActor
final class ConversationStayLandingTests: XCTestCase {
    private let source = AnswerSource(terminal: UUID().uuidString, project: "web")
    private let model = AppModel()
    private var window: UIWindow?
    private var following: Task<Void, Never>?

    /// The chat of an agent at work, on a turn taller than the screen, scrolled into it.
    override func setUp() async throws {
        let now = Int(Date().timeIntervalSince1970 * 1000)
        model.projects = [Project(["name": "web", "running": true, "statusEntries": [
            ["key": "claude_code_\(source.terminal)", "value": "Running", "timestamp": now,
             "paneID": source.terminal, "turnStart": now],
        ]])]
        XCTAssertTrue(model.isAgentWorking(source))
        following = Task { await model.conversations.follow(source) }
        // The first test can start before the app has its scene.
        for _ in 0..<50 where scene == nil { try await Task.sleep(for: .milliseconds(100)) }
        let window = try UIWindow(windowScene: XCTUnwrap(scene))
        window.rootViewController = UIHostingController(rootView: AgentConversationView(
            source: source, background: .black, onOpenPath: { _ in }, onCompose: { _ in }, onShowTerminal: {}
        ).environment(model))
        window.makeKeyAndVisible()
        self.window = window
        try await settle()
        let earlier = (1...6).flatMap { [prompt("p\($0)"), text("a\($0)")] }
        let turn = (1...15).flatMap { [text("said\($0)"), read("read\($0)a"), read("read\($0)b")] }
        land(earlier + [prompt("live")] + turn, reset: true)
        try await settle()
        // Still on its own way to the end, the chat takes a scroll no finger makes for its own.
        for _ in 0..<10 where try !isUp() {
            let list = try scroller
            list.setContentOffset(CGPoint(x: 0, y: end(list) - 500), animated: false)
            try await settle()
        }
        XCTAssertTrue(try isUp())
    }

    override func tearDown() async throws {
        following?.cancel()
        window?.isHidden = true
        window = nil
    }

    func testSentWithoutScrollingTheReaderStaysPutAsItGoesOutAndLands() async throws {
        let list = try scroller
        let reading = list.contentOffset.y, height = list.contentSize.height
        model.conversations.noteSent(source.terminal, "Next", stay: true)
        try await settle()
        XCTAssertEqual(list.contentOffset.y, reading, accuracy: 1, "sent")
        land([prompt("next", "Next")])
        try await settle()
        XCTAssertTrue(model.conversations.list(source.terminal).sending.isEmpty)
        XCTAssertEqual(list.contentOffset.y, reading, accuracy: 1, "landed")
        XCTAssertGreaterThan(list.contentSize.height, height - 100, "the turn being read folded")
    }

    func testSentAsAlwaysItTakesTheReaderToTheEnd() async throws {
        model.conversations.noteSent(source.terminal, "Next")
        try await settle()
        let list = try scroller
        XCTAssertEqual(list.contentOffset.y, end(list), accuracy: 2, "sent")
        land([prompt("next", "Next")])
        try await settle()
        XCTAssertEqual(list.contentOffset.y, end(list), accuracy: 2, "landed")
        land([text("answer"), read("more")])
        try await settle()
        XCTAssertEqual(list.contentOffset.y, end(list), accuracy: 2, "answered")
        model.projects = []
        try await settle()
        XCTAssertEqual(list.contentOffset.y, end(list), accuracy: 2, "done")
    }

    func testAnotherSentWhileTheFirstStillWaitsTakesTheReaderToTheEndToo() async throws {
        model.conversations.noteSent(source.terminal, "Next")
        try await settle()
        let list = try scroller
        list.setContentOffset(CGPoint(x: 0, y: end(list) - 500), animated: false)
        try await settle()
        XCTAssertTrue(try isUp())
        model.conversations.noteSent(source.terminal, "And then")
        try await settle()
        XCTAssertEqual(list.contentOffset.y, end(list), accuracy: 2)
    }

    private var scene: UIWindowScene? { UIApplication.shared.connectedScenes.first as? UIWindowScene }

    private func settle() async throws { try await Task.sleep(for: .milliseconds(700)) }

    private func land(_ items: [[String: Any]], reset: Bool = false) {
        model.conversations.apply(ConversationUpdate([
            "id": source.terminal, "ok": true, "reset": reset, "items": items,
        ]))
    }

    private func prompt(_ id: String, _ text: String? = nil) -> [String: Any] {
        ["id": id, "kind": "prompt", "text": text ?? id]
    }

    private func text(_ id: String) -> [String: Any] { ["id": id, "kind": "text", "text": "\(id): what was found."] }

    private func read(_ id: String) -> [String: Any] {
        ["id": id, "kind": "tool", "what": "read", "verb": "Read", "state": "done", "path": "src/\(id).ts"]
    }

    private func isUp() throws -> Bool {
        let list = try scroller
        return list.contentOffset.y < end(list) - 300
    }

    private func end(_ list: UIScrollView) -> CGFloat {
        list.contentSize.height + list.adjustedContentInset.bottom - list.bounds.height
    }

    private var scroller: UIScrollView {
        get throws {
            func tallest(_ view: UIView) -> [UIScrollView] {
                (view as? UIScrollView).map { [$0] } ?? [] + view.subviews.flatMap(tallest)
            }
            return try XCTUnwrap(tallest(XCTUnwrap(window)).max { $0.contentSize.height < $1.contentSize.height })
        }
    }
}
