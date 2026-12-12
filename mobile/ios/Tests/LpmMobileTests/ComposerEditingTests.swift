import XCTest
@testable import LpmMobile

@MainActor
final class ComposerEditingTests: XCTestCase {
    private let demo = "demo-storefront-claude"

    private func item(_ o: [String: Any]) -> ConversationItem { ConversationItem(o)! }

    func testTheLineSaysWhichPromptAndThatSendingRewinds() {
        let at = Date(timeIntervalSince1970: 1_700_000_000)
        XCTAssertEqual(ComposerEditing(item: "p", at: at).line,
                       "Editing your \(at.formatted(.dateTime.hour().minute())) prompt · sending rewinds to here")
        XCTAssertEqual(ComposerEditing(item: "p", at: nil).line, "Editing your prompt · sending rewinds to here")
    }

    func testSendRewindsToThePromptAndAsksOnlyWhenFilesChangedSince() {
        let items = [
            item(["id": "p1", "kind": "prompt", "text": "Fix it"]),
            item(["id": "e1", "kind": "tool", "what": "edit", "verb": "Edited", "subject": "a", "path": "/a.ts",
                  "state": "done"]),
            item(["id": "p2", "kind": "prompt", "text": "Now the tests"]),
            item(["id": "t2", "kind": "text", "text": "Done."]),
        ]
        let first = ComposerEditing(item: "p1", at: nil).plan(items)
        XCTAssertEqual(first, ConversationRewind.Plan(item: "p1", prompt: "Fix it", skip: 0, changed: 1,
                                                      paths: ["/a.ts"]))
        XCTAssertTrue(ComposerResend(plan: first!, tab: UUID()).asks)
        let second = ComposerEditing(item: "p2", at: nil).plan(items)
        XCTAssertFalse(ComposerResend(plan: second!, tab: UUID()).asks, "Chat only, without asking")
        XCTAssertNil(ComposerEditing(item: "gone", at: nil).plan(items), "a prompt no longer there is sent as a new one")
    }

    func testOnlyEditAndResendAsksTheMacToStopTheTurn() throws {
        let plan = ConversationRewind.Plan(item: "p1", prompt: "Fix it", skip: 2, changed: 1)
        let frame = { (stop: Bool?) throws -> [String: Any] in
            let text = stop.map {
                Wire.rewindAgent(project: "web", terminalId: "t", item: plan.item, prompt: plan.prompt, skip: plan.skip,
                                 code: true, stop: $0, reqId: "r")
            } ?? Wire.rewindAgent(project: "web", terminalId: "t", item: plan.item, prompt: plan.prompt,
                                  skip: plan.skip, code: false, reqId: "r")
            return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
        }
        let resend = try frame(true)
        XCTAssertEqual(resend["stop"] as? Bool, true)
        XCTAssertEqual(resend["restore"] as? String, "both")
        XCTAssertEqual(resend["skip"] as? Int, 2)
        XCTAssertNil(try frame(nil)["stop"], "Rewind to Here sends what it always did")
        XCTAssertNil(try frame(false)["stop"])
    }

    func testEditModeGoesWithItsPromptTab() {
        let store = ComposerStore(termId: "t", project: "p", label: "Claude", model: AppModel())
        store.text = "Fix it"
        store.editing = ComposerEditing(item: "p1", at: nil)
        store.newTab()
        XCTAssertNil(store.editing, "a new prompt replaces nothing")
        store.switchTab(0)
        XCTAssertEqual(store.editing?.item, "p1")
        store.afterSend()
        XCTAssertNil(store.editing, "sent, the composer is back to new messages")
    }

    func testCancelPutsTheMessageBoxBackAsItWas() {
        let store = ComposerStore(termId: "t", project: "p", label: "Claude", model: AppModel())
        store.text = "check the totals"
        store.editing = ComposerEditing(item: "p1", at: nil, draft: store.text, pictures: [])
        store.appendParagraph("how do i run the app")
        store.cancelEditing()
        XCTAssertNil(store.editing)
        XCTAssertEqual(store.text, "check the totals")
    }

    func testEditAndResendEditsOnlyWhereClaudeCanRewind() async {
        let model = AppModel()
        model.enterDemo()
        await waitUntil { model.canRewind(cli: "claude") }
        let source = AnswerSource(terminal: demo, project: "storefront")
        let claude = TerminalInfo(["id": demo, "project": "storefront", "label": "Claude", "cli": "claude"])
        model.editPrompt("Fix it", item: "\(demo)/ask", images: 0, in: claude, from: source)
        let composer = model.composerStore(for: demo, project: "storefront", label: "Claude")
        XCTAssertEqual(composer.text, "Fix it")
        XCTAssertEqual(composer.editing?.item, "\(demo)/ask")

        let codex = TerminalInfo(["id": "c", "project": "storefront", "label": "Codex", "cli": "codex"])
        model.editPrompt("Fix it", item: "c/1", images: 0, in: codex,
                         from: AnswerSource(terminal: "c", project: "storefront"))
        let other = model.composerStore(for: "c", project: "storefront", label: "Codex")
        XCTAssertEqual(other.text, "Fix it")
        XCTAssertNil(other.editing, "Send adds it as a new message, as before")
    }

    func testTheDemoStopsTheTurnToRewindThenTakesTheNewPrompt() async throws {
        let server = DemoServer()
        var replies: [[String: Any]] = []
        server.deliver = { text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { replies.append(o) }
        }
        let prompts = { server.world.conversations[self.demo, default: []].filter { $0["kind"] as? String == "prompt" } }
        server.receive(Wire.json(["t": "sub", "id": demo]))
        await waitUntil { !prompts().isEmpty }
        let first = try XCTUnwrap(prompts().first)
        let plan = ConversationRewind.Plan(item: first["id"] as? String ?? "", prompt: first["text"] as? String ?? "",
                                           skip: 0, changed: 0)
        let reply = { (reqId: String) in replies.last { $0["t"] as? String == "rewindAgent" && $0["reqId"] as? String == reqId } }

        server.receive(Wire.rewindAgent(project: "storefront", terminalId: demo, item: plan.item, prompt: plan.prompt,
                                        skip: 0, code: false, reqId: "r1"))
        await waitUntil { reply("r1") != nil }
        XCTAssertEqual(reply("r1")?["error"] as? String, "Wait for the agent to finish, then rewind.")
        XCTAssertFalse(prompts().isEmpty)

        server.receive(Wire.rewindAgent(project: "storefront", terminalId: demo, item: plan.item, prompt: plan.prompt,
                                        skip: 0, code: false, stop: true, reqId: "r2"))
        await waitUntil { reply("r2") != nil }
        XCTAssertEqual(reply("r2")?["ok"] as? Bool, true)
        XCTAssertEqual(server.world.conversations[demo]?.count, 0)
        XCTAssertFalse(server.demoBusy(demo))
        try? await Task.sleep(nanoseconds: 2_500_000_000)
        XCTAssertEqual(server.world.conversations[demo]?.count, 0, "the stopped run adds nothing more")

        server.demoType(demo, "Split the form into two steps")
        await waitUntil { prompts().count == 1 }
        XCTAssertEqual(prompts().first?["text"] as? String, "Split the form into two steps")
    }

    private func waitUntil(_ condition: @MainActor () -> Bool, seconds: Double = 5) async {
        let end = Date().addingTimeInterval(seconds)
        while !condition(), Date() < end {
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
    }
}
