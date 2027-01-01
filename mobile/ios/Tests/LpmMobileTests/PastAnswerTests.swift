import XCTest
@testable import LpmMobile

@MainActor
final class PastAnswerTests: XCTestCase {
    private func session(_ provider: String, _ id: String) -> AgentSession {
        AgentSession(["provider": provider, "sessionId": id, "title": "Cart"])
    }

    func testARequestNamesTheSessionAndNoTerminal() throws {
        let sent = Wire.lastAnswer(of: session("codex", "s1"), project: "web", reqId: "r")
        let frame = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(sent.utf8)) as? [String: Any])
        XCTAssertEqual(frame["session"] as? [String: String], ["provider": "codex", "sessionId": "s1"])
        XCTAssertEqual(frame["t"] as? String, "answers")
        XCTAssertNil(frame["id"])
    }

    func testTheDemoTellsHowItsSessionsEnded() async throws {
        let model = AppModel()
        model.enterDemo()
        defer { model.exitDemo() }
        await until { model.canReadPastAnswers }
        let cases: [(AgentSession, String)] = [
            (session("codex", "019a6c2e-zustand"),
             "Moved the cart to a Zustand store. The badge updates at once, and all 42 tests pass."),
            (session("claude", "e4a7f6c3-node22"), "No answer yet"),
            (session("cursor", "8d2b6e40-cards"), "Its answers can't be read here"),
        ]
        for (past, text) in cases {
            await model.readPastAnswer(past, project: "storefront")
            XCTAssertEqual(model.agentLaunch.pastAnswers[past.key]?.text, text)
        }
    }
}
