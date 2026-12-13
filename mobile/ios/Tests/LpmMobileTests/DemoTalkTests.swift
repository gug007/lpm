import XCTest
@testable import LpmMobile

/// The demo Mac's Talk: questions answered, sentences of several plans, changes
/// to the plan on screen, and "here" for the project the phone has open. The
/// Android demo answers the same (its goldens come from these handlers).
final class DemoTalkTests: XCTestCase {
    private let server = DemoServer()
    private let can: Set<String> = ["send", "steps", "when", "parts", "answer", "model"]

    private func reply(_ text: String, can: Set<String>? = nil, focus: String = "",
                       current: [String: Any]? = nil) -> [String: Any] {
        server.demoTalkReply(text, can: can ?? self.can, focus: focus, current: current)
    }

    private func plan(_ reply: [String: Any]) throws -> [String: Any] {
        XCTAssertEqual(reply["ok"] as? Bool, true, "\(reply)")
        return try XCTUnwrap(reply["plan"] as? [String: Any])
    }

    func testWhatsRunningIsAnswered() throws {
        let answer = try XCTUnwrap(reply("what's running?")["answer"] as? [String: Any])
        XCTAssertEqual(answer["title"] as? String, "1 running.")
        XCTAssertEqual(answer["lines"] as? [String], ["storefront: web, api."])
        XCTAssertEqual(answer["say"] as? String, "1 running. storefront: web, api.")
    }

    func testAgentQuestionsCountTheAgentTabs() throws {
        let answer = try XCTUnwrap(reply("Is the agent done")["answer"] as? [String: Any])
        let tabs = server.demoTalkTabs
        XCTAssertFalse(tabs.isEmpty)
        XCTAssertEqual(answer["title"] as? String,
                       tabs.count == 1 ? "1 agent tab open." : "\(tabs.count) agent tabs open.")
        let lines = try XCTUnwrap(answer["lines"] as? [String])
        XCTAssertEqual(lines.count, min(8, tabs.count))
        XCTAssertTrue(lines.contains("Claude · storefront"))
    }

    func testAPhoneThatDoesntNameAnswersGetsAPlan() throws {
        XCTAssertEqual(try plan(reply("what's running?", can: ["send"]))["kind"] as? String, "agent")
    }

    func testThenMakesAPlanOfSeveral() throws {
        let made = reply("restart storefront then have claude fix the tests in blog")
        XCTAssertEqual(made["candidates"] as? [String], [])
        let plan = try plan(made)
        XCTAssertEqual(plan["kind"] as? String, "parts")
        XCTAssertEqual(plan["project"] as? String, "")
        let parts = try XCTUnwrap(plan["parts"] as? [[String: Any]])
        XCTAssertEqual(parts.map { $0["kind"] as? String }, ["steps", "agent"])
        XCTAssertEqual((parts[0]["steps"] as? [[String: Any]])?.first?["do"] as? String, "restart")
        XCTAssertEqual(parts[1]["project"] as? String, "blog")
        XCTAssertEqual(parts[1]["agent"] as? String, "claude")
        XCTAssertEqual(parts[1]["prompt"] as? String, "have claude fix the tests in blog")
        XCTAssertEqual(parts.map { $0["candidates"] as? [String] }, [[], []])
    }

    func testAPartThatNamesNoProjectCarriesItsCandidates() throws {
        let parts = try XCTUnwrap(try plan(reply("restart storefront, and then fix the tests"))["parts"] as? [[String: Any]])
        XCTAssertEqual(parts[1]["project"] as? String, "")
        XCTAssertEqual(parts[1]["candidates"] as? [String], ["storefront", "api-gateway"])
    }

    func testAPieceThatFailsFailsTheSentence() {
        let failed = reply("restart storefront then delete blog")
        XCTAssertEqual(failed["ok"] as? Bool, false)
        XCTAssertEqual(failed["unsupported"] as? Bool, true)
    }

    func testWithoutPartsThenStaysOneSentence() throws {
        XCTAssertEqual(try plan(reply("restart storefront then fix it", can: ["send", "steps"]))["kind"] as? String,
                       "steps")
    }

    func testHereIsTheProjectOnScreen() throws {
        let focused = reply("fix the tests here", focus: "blog")
        XCTAssertEqual(try plan(focused)["project"] as? String, "blog")
        XCTAssertEqual(focused["candidates"] as? [String], [])
        XCTAssertEqual(try plan(reply("fix the tests here", focus: "nope"))["project"] as? String, "")
        XCTAssertEqual(try plan(reply("fix the tests", focus: "blog"))["project"] as? String, "")
    }

    func testAChangeMovesItOrSwapsTheAgent() throws {
        let current: [String: Any] = ["kind": "agent", "project": "blog", "where": "here", "agent": "claude",
                                      "prompt": "x", "label": "", "tab": "", "when": "now", "at": 0, "repeat": "",
                                      "steps": [[String: Any]](), "model": "opus", "effort": "high"]
        let worktree = try plan(reply("make it a worktree", current: current))
        XCTAssertEqual(worktree["where"] as? String, "worktree")
        XCTAssertEqual(worktree["label"] as? String, "talk")
        XCTAssertEqual(worktree["model"] as? String, "opus")
        let codex = try plan(reply("use Codex", current: current))
        XCTAssertEqual(codex["agent"] as? String, "codex")
        XCTAssertNil(codex["model"])
        XCTAssertNil(codex["effort"])
        let back = try plan(reply("run it here", current: worktree))
        XCTAssertEqual(back["where"] as? String, "here")
        XCTAssertEqual(back["label"] as? String, "")
        let missed = reply("faster please", current: current)
        XCTAssertEqual(missed["ok"] as? Bool, false)
        XCTAssertEqual(missed["error"] as? String, "I didn't catch what to change.")
        XCTAssertEqual(missed["unsupported"] as? Bool, false)
    }

    func testAChangeToAPlanOfSeveralChangesItsNewAgents() throws {
        let made = try plan(reply("restart storefront then have claude fix the tests in blog"))
        let changed = try plan(reply("in a duplicate", current: made))
        let parts = try XCTUnwrap(changed["parts"] as? [[String: Any]])
        XCTAssertEqual(parts[0]["where"] as? String, "here")
        XCTAssertEqual(parts[1]["where"] as? String, "copy")
        XCTAssertEqual(parts[1]["label"] as? String, "talk")
    }
}
