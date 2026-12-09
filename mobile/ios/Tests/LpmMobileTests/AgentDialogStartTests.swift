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

    func testAPickOfTheStartQuestionNamesNoReport() throws {
        let read = AgentDialogRead(["project": "shop", "terminalId": "t", "dialog": trust])
        XCTAssertNotNil(read.dialog)
        let pick = try frame(Wire.pickAgentDialog(read, option: "2", reqId: "r"))
        XCTAssertEqual(pick["start"] as? Bool, true)
        XCTAssertNil(pick["key"])
        XCTAssertNil(pick["ts"])
        XCTAssertEqual(pick["dialog"] as? String, "t-1")
    }

    func testAPickWhileTheAgentWaitsNamesItsReport() throws {
        let read = AgentDialogRead(["project": "shop", "terminalId": "t", "key": "claude_code_s1", "ts": 7,
                                    "dialog": trust])
        let pick = try frame(Wire.pickAgentDialog(read, option: "2", reqId: "r"))
        XCTAssertNil(pick["start"])
        XCTAssertEqual(pick["key"] as? String, "claude_code_s1")
        XCTAssertEqual(pick["ts"] as? Int, 7)
    }
}
