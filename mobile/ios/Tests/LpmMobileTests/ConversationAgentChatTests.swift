import SwiftUI
import XCTest
@testable import LpmMobile

/// The own chat of an agent the tab's one sent off.
@MainActor
final class ConversationAgentChatTests: XCTestCase {
    private let model = AppModel()
    private let source = AnswerSource(terminal: DemoServer.agentAtWork, project: "api-gateway", agent: "call")
    private var window: UIWindow?

    override func tearDown() async throws {
        window?.isHidden = true
        window = nil
        model.exitDemo()
    }

    func testReadsTheRestOfALongPromptAsTheTabsChatDoes() async throws {
        model.enterDemo()
        try await until("the demo's Mac is there") { self.model.link.isReady && self.scene != nil }
        let tool = ConversationTool(["what": "other", "verb": "Ran agent", "subject": "Count the log"])
        let window = try UIWindow(windowScene: XCTUnwrap(scene))
        window.rootViewController = UIHostingController(rootView: ConversationAgentChat(
            source: source, agent: TrayAgent(id: "call", tool: tool, at: nil, state: .back), main: "Claude",
            surface: .black, onOpenPath: { _ in }, onCompose: { _ in }, onBack: {}
        ).environment(model))
        window.makeKeyAndVisible()
        self.window = window
        try await until("its chat is there") { self.model.conversations.list(self.source.key).loaded }

        // One cut inside a block reads the rest by itself once it's on screen. The demo's Mac
        // answers for the entries of its own tab.
        model.conversations.apply(ConversationUpdate([
            "id": source.terminal, "agent": "call", "ok": true, "reset": true,
            "items": [["id": "\(source.terminal)/race", "kind": "prompt",
                       "text": "Count the log:\n```\n10:00 sav…", "cut": true]],
        ]))
        let item = try XCTUnwrap(model.conversations.list(source.key).items.first)
        XCTAssertNotNil(item.closed)
        try await until("the rest is read") { self.model.conversations.wholePrompt(self.source, item) != nil }
    }

    private var scene: UIWindowScene? { UIApplication.shared.connectedScenes.first as? UIWindowScene }

    private func until(_ what: String, _ done: () -> Bool) async throws {
        for _ in 0..<100 {
            if done() { return }
            try await Task.sleep(for: .milliseconds(50))
        }
        XCTFail("Timed out before \(what)")
    }
}
