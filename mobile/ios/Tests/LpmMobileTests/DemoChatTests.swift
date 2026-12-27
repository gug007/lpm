import XCTest
@testable import LpmMobile

/// What Demo Mode's Mac answers for the chat: approvals one after another, output cut and
/// whole, a message taken back, one file of a turn undone, and a plan put up.
@MainActor
final class DemoChatTests: XCTestCase {
    private var server: DemoServer!
    private var frames: [[String: Any]] = []
    private let tab = DemoServer.agentAtWork

    override func setUp() async throws {
        server = DemoServer()
        frames = []
        server.deliver = { [weak self] text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { self?.frames.append(o) }
        }
    }

    private func reply(_ reqId: String) async -> [String: Any]? {
        await until { self.frames.last { $0["reqId"] as? String == reqId } }
    }

    private func until<T>(_ read: () -> T?) async -> T? {
        let end = Date().addingTimeInterval(8)
        while Date() < end {
            if let found = read() { return found }
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
        return nil
    }

    private func dialog(_ terminal: String, _ project: String) -> AgentDialogRead? {
        server.receive(Wire.json(["t": "agentDialog", "project": project, "terminalId": terminal]))
        return frames.last { $0["t"] as? String == "agentDialog" }.map(AgentDialogRead.init)
    }

    private func entry(_ terminal: String, _ name: String) -> [String: Any]? {
        server.world.conversations[terminal]?.first { $0["id"] as? String == "\(terminal)/\(name)" }
    }

    func testAsksForOneApprovalAfterAnother() async throws {
        server.claudeRespond(tab, prompt: "Go on with it")
        let first = await until { self.dialog(self.tab, "api-gateway").flatMap { $0.dialog?.place == nil ? nil : $0 } }
        let migrate = try XCTUnwrap(first)
        XCTAssertEqual(migrate.dialog?.place, "1 of 2")
        XCTAssertEqual(migrate.dialog?.commandPurpose, "Create the table that keeps each key's limit")
        let items = (server.world.conversations[tab] ?? []).compactMap(ConversationItem.init)
        XCTAssertEqual(ConversationAsk.stepAsked(ConversationAsk.askedSteps(items), migrate.dialog!)?.id, "\(tab)/migrate")

        server.receive(Wire.writeAgentDialog(migrate, option: "1", text: "Keep the old table", approve: false, reqId: "a1"))
        let took = await reply("a1")
        XCTAssertEqual(took?["ok"] as? Bool, true)
        XCTAssertNotNil(entry(tab, "migrate")?["began"])
        let second = await until { self.dialog(self.tab, "api-gateway").flatMap { $0.dialog?.place == "2 of 2" ? $0 : nil } }
        let route = try XCTUnwrap(second)
        server.receive(Wire.pickAgentDialog(route, option: "1", reqId: "a2"))
        let ended = await until {
            self.server.world.conversations[self.tab]?.last.flatMap { $0["kind"] as? String == "text" ? $0["text"] as? String : nil }
        }
        XCTAssertEqual(ended?.hasPrefix("Search now takes 60 requests a minute"), true)
        XCTAssertEqual(entry(tab, "migrate")?["state"] as? String, "done")
    }

    func testGivesTheWholeOfACutOutputWhenAsked() async throws {
        func output(_ whole: Bool, _ reqId: String) async throws -> ConversationPart {
            server.receive(Wire.conversationDetail(id: tab, project: "api-gateway", item: "\(tab)/race", whole: whole,
                                                   reqId: reqId))
            let answer = await reply(reqId)
            let parts = try XCTUnwrap(answer?["parts"] as? [[String: Any]]).map(ConversationPart.init)
            return try XCTUnwrap(parts.last)
        }
        let cut = try await output(false, "d1"), whole = try await output(true, "d2")
        XCTAssertTrue(cut.isCut)
        XCTAssertFalse(whole.isCut)
        XCTAssertEqual(whole.text.count, cut.earlier + cut.held.count)
        XCTAssertTrue(whole.text.hasSuffix(cut.held))
    }

    func testTakesAMessageOutOfTheQueue() async throws {
        let busy = "demo-storefront-claude"
        server.queueClaudeInput(busy, "Skip the tests\r")
        server.receive(Wire.takeBack(project: "storefront", terminalId: busy, queued: ["Skip the tests", "Then push"],
                                     at: 0, reqId: "t1"))
        let taken = await reply("t1")
        XCTAssertEqual(taken?["taken"] as? String, "taken")
        XCTAssertEqual(server.world.terminals["storefront"]?.first { $0.id == busy }?.queuedInput, "Then push")
        server.receive(Wire.takeBack(project: "api-gateway", terminalId: tab, queued: ["Gone"], at: 0, reqId: "t2"))
        let read = await reply("t2")
        XCTAssertEqual(read?["taken"] as? String, "read")
    }

    func testUndoesOneFileOfATurnAndBringsItBack() async throws {
        let tab = "demo-storefront-claude", checkpoint = "cp-\(tab)/p"
        server.world.conversations[tab] = [["id": "\(tab)/p", "kind": "prompt", "text": "Split checkout", "at": 1000]]
        for (path, verb) in [("lib/payments.ts", "Edited"), ("README.md", "Created")] {
            _ = server.demoCheckpointTurn(tab, ["kind": "tool", "what": "edit", "verb": verb, "path": path,
                                                "state": "done", "added": 3])
        }
        server.receive(Wire.undoFilePlan(terminalId: tab, checkpoint: checkpoint, path: "README.md", reqId: "u1"))
        let planned = await reply("u1")
        let plan = UndoPlan(try XCTUnwrap(planned?["plan"] as? [String: Any]))
        XCTAssertEqual(plan.list, [UndoFile(path: "README.md", added: 3, created: true)])

        server.receive(Wire.undoFile(terminalId: tab, checkpoint: checkpoint, path: "README.md", reqId: "u2"))
        let done = await reply("u2")
        let undo = try XCTUnwrap(done?["undo"] as? String)
        let prompt = { self.server.world.conversations[tab]?.first }
        XCTAssertEqual(prompt()?["undoneFiles"] as? [String], ["README.md"])
        XCTAssertEqual(prompt()?["checkpoint"] as? String, checkpoint)
        server.receive(Wire.undoFile(terminalId: tab, checkpoint: checkpoint, path: "README.md", reqId: "u3"))
        let again = await reply("u3")
        XCTAssertEqual(again?["error"] as? String, "This file is already back to how it was before this turn.")

        server.receive(Wire.undoTurnRedo(terminalId: tab, undo: undo, reqId: "u4"))
        let back = await reply("u4")
        XCTAssertEqual(back?["ok"] as? Bool, true)
        XCTAssertNil(prompt()?["undoneFiles"])
    }

    func testAPlanTakesWhatToChangeAndIsPutUpAgain() async throws {
        server.demoPutUpPlan(tab, prompt: "Cache the catalog", after: 0.1)
        let first = await until { self.dialog(self.tab, "api-gateway").flatMap { $0.dialog?.asksAboutPlan == true ? $0 : nil } }
        let plan = try XCTUnwrap(first)
        server.receive(Wire.writeAgentDialog(plan, option: "3", text: "Keep Redis out of it", approve: false, reqId: "p1"))
        let next = await until {
            self.dialog(self.tab, "api-gateway").flatMap {
                $0.dialog?.asksAboutPlan == true && $0.dialog?.id != plan.dialog?.id ? $0 : nil
            }
        }
        XCTAssertNotNil(next)
        XCTAssertEqual((entry(tab, "plan-2")?["plan"] as? String)?.contains("Keep Redis out of it"), true)
        XCTAssertEqual(entry(tab, "plan-1")?["state"] as? String, "failed")
    }
}
