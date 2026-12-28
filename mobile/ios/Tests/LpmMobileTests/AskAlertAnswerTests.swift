import XCTest
@testable import LpmMobile

/// What an alert's, a widget's and the Watch's answer names, and the last line of what is asked:
/// a press on another question's button answers nothing, and nothing is hidden beside Allow.
final class AskAlertAnswerTests: XCTestCase {
    private let dialog: [String: Any] = [
        "id": "0123456789abcdef", "question": "Do you want to proceed?",
        "details": ["Bash command", "Build the storefront", "npm run build && \\", "… 3 more lines"],
        "allow": "Yes, and don't ask again", "allowKey": "2",
    ]

    private func info(ts: Int = 42, dialog: [String: Any]? = nil) throws -> [AnyHashable: Any] {
        var info: [AnyHashable: Any] = ["project": "api", "terminalId": "t1", "statusKey": "claude_t1", "ts": ts]
        try XCTUnwrap(AgentAlertDialog(payload: dialog ?? self.dialog)).carry(into: &info)
        return info
    }

    private func frame(_ answer: AgentAnswer) throws -> [String: Any] {
        let text = Wire.answerAgent(answer, reqId: "r1")
        return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
    }

    func testDenyNamesTheQuestionItTurnsDown() throws {
        let deny = try XCTUnwrap(AgentAnswer(userInfo: try info(), action: "lpm.answer.deny", text: nil))
        let sent = try frame(deny)
        XCTAssertEqual(sent["action"] as? String, "deny")
        XCTAssertEqual(sent["dialog"] as? String, "0123456789abcdef")
        XCTAssertNil(sent["option"])

        let plain: [AnyHashable: Any] = ["project": "api", "terminalId": "t1", "statusKey": "claude_t1", "ts": 42]
        let older = try XCTUnwrap(AgentAnswer(userInfo: plain, action: "lpm.answer.deny", text: nil))
        XCTAssertNil(try frame(older)["dialog"], "an alert that named none answers as before")
    }

    func testTheWatchAnswersOnlyTheQuestionItShowed() throws {
        let shown = WatchItems.asked(try info())
        XCTAssertEqual(shown, WatchQuestion(dialog: "0123456789abcdef", ts: 42))
        XCTAssertFalse(WatchItems.changed(shown, now: WatchItems.asked(try info())))
        XCTAssertTrue(WatchItems.changed(shown, now: WatchItems.asked(try info(ts: 43))), "asked again")
        let other = dialog.merging(["id": "fedcba9876543210"]) { $1 }
        XCTAssertTrue(WatchItems.changed(shown, now: WatchItems.asked(try info(dialog: other))))
        XCTAssertFalse(WatchItems.changed(nil, now: shown), "an older Watch doesn't say")

        let request = WatchRequest.answer(item: "n1", action: "lpm.answer.deny", text: nil, asked: shown)
        XCTAssertEqual(WatchWire.decode(WatchRequest.self, from: WatchWire.message(request)), request)
    }

    func testTheLineThatSaysMoreIsLeftOutIsNeverCut() throws {
        let ask = try XCTUnwrap(AgentAlertDialog(payload: dialog))
        XCTAssertEqual(ask.subject, "Bash command · Build the storefront · npm run build && \\")
        XCTAssertEqual(ask.kept, "… 3 more lines · Allow picks “Yes, and don't ask again”")

        let one = AgentAskDetails(["Edit file", "src/app.ts", "… 1 more line"])
        XCTAssertEqual(one.about, ["Edit file", "src/app.ts"])
        XCTAssertEqual(one.kept, ["… 1 more line"])
        XCTAssertEqual(AgentAskDetails(["Edit file", "… and more"]).kept, [])
        XCTAssertEqual(WatchItems.code(in: ["Bash command", "Build it", "npm run build && \\", "… 3 more lines"]), 2)
    }
}
