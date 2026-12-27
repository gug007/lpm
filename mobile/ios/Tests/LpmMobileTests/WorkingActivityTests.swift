import XCTest
@testable import LpmMobile

/// The desktop's src/conversation/activity.test.ts, on the phone's Working line.
final class WorkingActivityTests: XCTestCase {
    private func tool(_ id: String, what: String = "run", verb: String = "Ran", subject: String = "",
                      code: Bool = false, state: String = "done") -> ConversationItem {
        ConversationItem(["id": id, "kind": "tool", "what": what, "verb": verb, "subject": subject,
                          "code": code, "state": state])!
    }

    private let prompt = ConversationItem(["id": "p", "kind": "prompt", "text": "Fix the test"])!

    func testARowsAgentIsFoundByItsLabel() {
        let label = agentProviderLabel(forStatusKey: "claude_code_a")
        XCTAssertEqual(providerMeta(label).short, "Claude")
        XCTAssertNotNil(AgentMark(label))
        XCTAssertEqual(providerMeta(agentProviderLabel(forStatusKey: "gemini_a")).short, "Gemini")
        XCTAssertEqual(providerMeta("codex").short, "Codex")
        XCTAssertEqual(agentId("omp"), "omp")
    }

    func testNamesTheNewestCallStillRunning() {
        let items = [
            prompt,
            tool("a", what: "read", verb: "Read", subject: "a.ts", code: true),
            tool("b", verb: "Running", subject: "npm test", code: true, state: "running"),
            ConversationItem(["id": "t", "kind": "text", "text": "Running the tests."])!,
        ]
        XCTAssertEqual(WorkingActivity.of(items), WorkingActivity(verb: "Running", subject: "npm test", code: true,
                                                                   command: true))
        XCTAssertEqual(WorkingActivity.of([prompt, tool("a", what: "read", verb: "Reading", state: "running")])?.command,
                       false)
    }

    func testWaitsOnTheAgentsClaudeSentOffWhileTheyWork() {
        let agent = { (id: String, subject: String) in
            ConversationItem(["id": id, "kind": "tool", "what": "other", "verb": "Running", "subject": subject,
                              "state": "running", "agent": [String: Any]()])!
        }
        XCTAssertEqual(WorkingActivity.of([prompt, agent("a", "Find callers")]),
                       WorkingActivity(verb: "Waiting", subject: "on Find callers"))
        XCTAssertEqual(WorkingActivity.of([prompt, agent("a", "Find callers"), agent("b", "Check docs")]),
                       WorkingActivity(verb: "Waiting", subject: "on 2 agents"))
    }

    func testIsThinkingWhileTheNewestEntryIsAThought() {
        let items = [prompt, tool("b", verb: "Running", state: "running"), tool("c", what: "think", verb: "Thought")]
        XCTAssertEqual(WorkingActivity.of(items), WorkingActivity(verb: "Thinking"))
    }

    func testCountsWhatTheLiveTurnHasWrittenSoFarFromTheEntryThatOpenedIt() {
        let opened = { (id: String, written: Int) in
            ConversationItem(["id": id, "kind": "prompt", "text": "Fix it", "turn": ["tokens": ["outputTokens": written]]])!
        }
        XCTAssertEqual(WorkingActivity.tokens([opened("p0", 900), tool("a"), opened("p1", 7140), tool("b", state: "running")]), 7140)
        XCTAssertNil(WorkingActivity.tokens([opened("p0", 900), tool("a"), prompt]))
        XCTAssertNil(WorkingActivity.tokens([tool("a")]))
    }

    func testSaysNothingWhenNoCallOfThisTurnIsRunning() {
        XCTAssertNil(WorkingActivity.of([tool("x", verb: "Running", state: "running"), prompt, tool("a")]))
        XCTAssertNil(WorkingActivity.of([]))
    }
}
