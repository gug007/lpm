import XCTest
@testable import LpmMobile

/// The question an agent asks before it starts, read and answered with no report
/// standing for it (PROTOCOL.md, Before the agent starts). Android's AgentDialogStartTest.
final class AgentDialogStartTests: XCTestCase {
    private let trust: [String: Any] = [
        "id": "t-1", "question": "Accessing workspace:", "details": ["/Users/dev/shop"],
        "options": [["key": "1", "label": "No, exit", "description": "", "typed": false],
                    ["key": "2", "label": "Yes, I trust this folder", "description": "", "typed": false,
                     "selected": true]],
    ]

    private func frame(_ text: String) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
    }

    func testAStartReadAsksForWhatTheScreenShowsWithNothingWaiting() throws {
        XCTAssertEqual(try frame(Wire.agentDialog(project: "shop", terminalId: "t", start: true))["start"] as? Bool,
                       true)
        XCTAssertNil(try frame(Wire.agentDialog(project: "shop", terminalId: "t"))["start"])
    }

    func testAQuestionAskedBesideTheMessageBoxHoldsNoMessage() throws {
        for start in [true, false] {
            let read = try frame(Wire.agentDialog(project: "shop", terminalId: "t", start: start))
            XCTAssertEqual(read["aside"] as? Bool, true)
        }
        func reply(_ dialog: [String: Any]) -> AskReply {
            AskReply(AgentDialogRead(["project": "shop", "terminalId": "t", "key": "k", "ts": 7, "dialog": dialog]),
                     agent: "Claude", writes: true)
        }
        XCTAssertEqual(reply(trust), .wait)
        XCTAssertEqual(reply(trust.merging(["aside": true]) { $1 }), .prompt)
    }

    func testAPickOfTheStartQuestionNamesNoReport() throws {
        let read = AgentDialogRead(["project": "shop", "terminalId": "t", "dialog": trust])
        XCTAssertNotNil(read.dialog)
        let pick = try frame(Wire.pickAgentDialog(read, option: "2", reqId: "r"))
        XCTAssertEqual(pick["start"] as? Bool, true)
        XCTAssertNil(pick["key"])
        XCTAssertNil(pick["ts"])
        XCTAssertEqual(pick["dialog"] as? String, "t-1")
        let write = try frame(Wire.writeAgentDialog(read, option: "2", text: "x", approve: false, reqId: "r"))
        let form = try frame(Wire.actOnAgentDialog(read, form: .tab(1), reqId: "r"))
        for answer in [write, form] {
            XCTAssertEqual(answer["start"] as? Bool, true)
            XCTAssertNil(answer["key"])
            XCTAssertNil(answer["ts"])
        }
    }

    func testAPickWhileTheAgentWaitsNamesItsReport() throws {
        let read = AgentDialogRead(["project": "shop", "terminalId": "t", "key": "claude_code_s1", "ts": 7,
                                    "dialog": trust])
        let pick = try frame(Wire.pickAgentDialog(read, option: "2", reqId: "r"))
        XCTAssertNil(pick["start"])
        XCTAssertEqual(pick["key"] as? String, "claude_code_s1")
        XCTAssertEqual(pick["ts"] as? Int, 7)
        let write = try frame(Wire.writeAgentDialog(read, option: "2", text: "x", approve: false, reqId: "r"))
        XCTAssertNil(write["start"])
        XCTAssertEqual(write["key"] as? String, "claude_code_s1")
    }
}
