import XCTest
@testable import LpmMobile

final class ChatCommandsTests: XCTestCase {
    private func item(_ o: [String: Any]) -> ConversationItem { ConversationItem(o)! }

    func testOnlyRewindAndStatusAloneAreAnsweredInTheChat() {
        XCTAssertEqual(ChatCommand.of(" /rewind\n"), .rewind)
        XCTAssertEqual(ChatCommand.of("/status"), .status)
        XCTAssertNil(ChatCommand.of("/rewind now"))
        XCTAssertNil(ChatCommand.of("/statusline"))
    }

    @MainActor
    func testACommandIsOpenedOnce() {
        let commands = ChatCommands()
        commands.ask(.status, in: "t1")
        XCTAssertNil(commands.take("t2"))
        XCTAssertEqual(commands.take("t1"), .status)
        XCTAssertNil(commands.take("t1"))
    }

    func testTheRewindListIsNewestFirstWithTheFilesChangedSinceAndNoCommands() {
        let edit: (String, String) -> ConversationItem = { id, path in
            self.item(["id": id, "kind": "tool", "what": "edit", "verb": "Edited", "subject": "a",
                       "path": path, "state": "done"])
        }
        let items = [
            item(["id": "p1", "kind": "prompt", "text": "Add a cart"]),
            edit("e1", "/cart.ts"),
            item(["id": "p2", "kind": "prompt", "text": "/compact"]),
            item(["id": "p3", "kind": "prompt", "text": "! npm test"]),
            edit("e2", "/cart.ts"),
            edit("e3", "/total.ts"),
            item(["id": "p4", "kind": "prompt", "text": "Ship it"]),
        ]
        XCTAssertEqual(ConversationRewind.choices(items).map { [$0.item.id, String($0.changed)] },
                       [["p4", "0"], ["p3", "2"], ["p1", "2"]])
        XCTAssertFalse(ConversationRewind.rewindsTo("/plugin:skill args"))
        XCTAssertTrue(ConversationRewind.rewindsTo("/src/cart.ts is broken"))
    }

    func testTheStatusIsReadInItsGroups() {
        let frame = #"{"t":"agentStatus","ok":true,"reqId":"r1","groups":[{"rows":[{"label":"Version","value":"2.1.337"}]},{"title":"System diagnostics","rows":[{"label":"","value":"⚠ Check it"}]}]}"#
        guard case let .agentStatus(reqId, reply) = Wire.Inbound.parse(frame) else { return XCTFail("not read as a status") }
        let groups = [
            AgentStatusGroup(rows: [AgentStatusRow(label: "Version", value: "2.1.337")]),
            AgentStatusGroup(title: "System diagnostics", rows: [AgentStatusRow(label: "", value: "⚠ Check it")]),
        ]
        XCTAssertEqual(reqId, "r1")
        XCTAssertEqual(reply, .read(groups))
        XCTAssertEqual(AgentStatusGroup.text(groups), "Version: 2.1.337\n\nSystem diagnostics\n⚠ Check it")
    }

    func testAStatusTheMacCouldntReadSaysWhy() {
        let frame = #"{"t":"agentStatus","ok":false,"error":"Claude didn't show its status.","reqId":"r2"}"#
        guard case let .agentStatus(_, reply) = Wire.Inbound.parse(frame) else { return XCTFail("not read as a status") }
        XCTAssertEqual(reply, .failed("Claude didn't show its status."))
    }
}
