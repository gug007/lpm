import XCTest
@testable import LpmMobile

/// Talk plans as PROTOCOL.md's Talk section has them: plans of several, a new
/// agent's model, answers, and changes said to a plan.
final class TalkPlanTests: XCTestCase {
    private func agent(_ fields: [String: Any] = [:]) -> [String: Any] {
        ["kind": "agent", "project": "blog", "where": "here", "agent": "claude", "prompt": "Fix it", "label": "",
         "tab": "", "when": "now", "at": 0, "repeat": "", "steps": [[String: Any]]()].merging(fields) { _, new in new }
    }

    private let restart: [String: Any] = [
        "kind": "steps", "project": "", "where": "here", "agent": "", "prompt": "", "label": "", "tab": "",
        "when": "now", "at": 0, "repeat": "",
        "steps": [["do": "restart", "project": "storefront", "services": [String](), "action": "", "label": ""]],
    ]

    private func plan(_ o: [String: Any]) throws -> TalkPlan { try XCTUnwrap(TalkPlan(o)) }

    private func parts(_ list: [[String: Any]]) throws -> TalkPlan {
        try plan(["kind": "parts", "project": "", "where": "here", "agent": "", "prompt": "", "label": "",
                  "tab": "", "when": "now", "at": 0, "repeat": "", "steps": [[String: Any]](), "parts": list])
    }

    // MARK: the wire

    func testTheSheetNamesWhatItShowsAndTheWatchLess() {
        XCTAssertEqual(Wire.talkCan, ["send", "steps", "when", "parts", "answer", "model"])
        XCTAssertEqual(Wire.watchTalkCan, ["send", "steps", "when", "answer"])
        XCTAssertFalse(Wire.talkCan.contains("todo"))
        XCTAssertFalse(Wire.talkCan.contains("day"))
    }

    func testAPlanRequestCarriesFocusAndTheCurrentPlan() throws {
        let current = try plan(agent(["model": "opus"]))
        let frame = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(Wire.talkPlan(
            reqId: "r1", text: "use Codex", focus: TalkFocus(project: "blog", tab: "k1"), current: current).utf8))
            as? [String: Any])
        XCTAssertEqual(frame["can"] as? [String], Wire.talkCan)
        XCTAssertEqual(frame["focus"] as? [String: String], ["project": "blog", "tab": "k1"])
        XCTAssertEqual((frame["current"] as? [String: Any])?["model"] as? String, "opus")
        let bare = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(Wire.talkPlan(
            reqId: "r2", text: "hi", can: Wire.watchTalkCan).utf8)) as? [String: Any])
        XCTAssertNil(bare["focus"])
        XCTAssertNil(bare["current"])
        XCTAssertEqual(bare["can"] as? [String], Wire.watchTalkCan)
    }

    @MainActor func testATakeHintsWhatItsWordsNameWhenItSays() throws {
        let talk = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(Wire.dictateStart(id: "a", hint: "talk").utf8))
            as? [String: Any])
        XCTAssertEqual(talk["hint"] as? String, "talk")
        XCTAssertEqual(DictationStore.hint(for: "saas-app"), "project:saas-app")
        let other = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(Wire.dictateStart(id: "b").utf8))
            as? [String: Any])
        XCTAssertNil(other["hint"])
    }

    func testAnActionSaysWhatItRuns() throws {
        let runs = try XCTUnwrap(TalkStep(["do": "action", "project": "blog", "action": "deploy", "label": "Deploy",
                                           "cmd": "./deploy.sh"]))
        XCTAssertEqual(runs.cmd, "./deploy.sh")
        XCTAssertFalse(runs.opensPage)
        let opens = try XCTUnwrap(TalkStep(["do": "action", "project": "blog", "action": "report", "page": true]))
        XCTAssertTrue(opens.opensPage)
        XCTAssertEqual(opens.cmd, "")
    }

    func testAPlanOfSeveralReadsAndGoesBackWhole() throws {
        let read = try parts([restart, agent(["project": "", "candidates": ["blog", "storefront"]])])
        XCTAssertEqual(read.kind, .parts)
        XCTAssertEqual(read.parts.map(\.kind), [.steps, .agent])
        XCTAssertEqual(read.parts[1].candidates, ["blog", "storefront"])
        XCTAssertEqual(read.title, "Run these 2 things?")
        XCTAssertEqual(read.stepCount, "3 steps")
        XCTAssertFalse(read.canRun)
        XCTAssertFalse(read.later)
        let json = read.json
        let sent = try XCTUnwrap(json["parts"] as? [[String: Any]])
        XCTAssertEqual(sent.count, 2)
        XCTAssertEqual(sent[1]["candidates"] as? [String], ["blog", "storefront"])
        XCTAssertNil(sent[0]["candidates"])
        XCTAssertEqual(try plan(json), read)
        var picked = read
        picked.parts[1].project = "blog"
        XCTAssertTrue(picked.canRun)
    }

    func testOptionalFieldsAreLeftOutWhenEmpty() throws {
        let json = try plan(agent()).json
        for key in ["model", "effort", "parts", "candidates"] { XCTAssertNil(json[key], key) }
        let chosen = try plan(agent(["model": "opus", "effort": "high"])).json
        XCTAssertEqual(chosen["model"] as? String, "opus")
        XCTAssertEqual(chosen["effort"] as? String, "high")
    }

    func testAnAnswerIsNoPlan() {
        let reply = TalkPlanReply(["reqId": "q", "ok": true,
                                   "answer": ["title": "1 running.", "lines": ["storefront: web, api."],
                                              "say": "1 running. storefront: web, api."]])
        XCTAssertNil(reply.plan)
        XCTAssertEqual(reply.answer?.title, "1 running.")
        XCTAssertEqual(reply.answer?.lines, ["storefront: web, api."])
        XCTAssertEqual(reply.answer?.say, "1 running. storefront: web, api.")
        XCTAssertNil(TalkPlanReply(["reqId": "q", "ok": false, "error": "No", "answer": ["title": "x"]]).answer)
    }

    // MARK: changes on the phone

    func testDroppingToOnePartMakesItThePlan() throws {
        let three = try parts([restart, agent(["project": "", "candidates": ["blog"]]), agent(["prompt": "B"])])
        let two = three.dropping(part: 2)
        XCTAssertEqual(two.plan.parts.count, 2)
        XCTAssertNil(two.candidates)
        let one = two.plan.dropping(part: 0)
        XCTAssertEqual(one.plan.kind, .agent)
        XCTAssertEqual(one.plan.candidates, [])
        XCTAssertEqual(one.candidates, ["blog"])
    }

    func testAnotherAgentKeepsOnlyTheModelItOffers() throws {
        let agents = DemoServer.demoAgentOptions.map(AgentOption.init)
        var plan = try plan(agent(["model": "opus", "effort": "max"]))
        plan.pickAgent("codex", among: agents)
        XCTAssertEqual([plan.agent, plan.model, plan.effort], ["codex", "", ""])
        plan.pickModel("gpt-5.5", among: agents)
        plan.effort = "high"
        plan.pickAgent("claude", among: agents)
        XCTAssertEqual([plan.model, plan.effort], ["", "high"])
        var kept = try self.plan(agent(["model": "", "effort": "high"]))
        kept.pickAgent("codex", among: agents)
        XCTAssertEqual(kept.effort, "high")
        kept.pickAgent("gemini", among: agents)
        XCTAssertEqual([kept.model, kept.effort], ["", ""])
    }

    // MARK: what a change did

    func testAChangeSaysWhatItChanged() throws {
        let before = try plan(agent())
        XCTAssertEqual(try plan(agent()).changeSummary(from: before), "Nothing changed")
        XCTAssertEqual(try plan(agent(["where": "worktree", "label": "talk"])).changeSummary(from: before),
                       "Changed where it runs and the name")
        XCTAssertEqual(try plan(agent(["agent": "codex", "model": "gpt-5.5", "project": "storefront"]))
            .changeSummary(from: before), "Changed the project, the agent and the model")
        XCTAssertEqual(try plan(agent(["prompt": "  Fix it \n"])).changeSummary(from: before), "Nothing changed")
        XCTAssertEqual(try plan(restart).changeSummary(from: before), "Changed the kind of plan")
        XCTAssertEqual(try parts([restart, agent()]).changeSummary(from: before), "Added to the plan")
    }

    func testAChangeToAPlanOfSeveralComparesPartByPart() throws {
        let before = try parts([restart, agent()])
        XCTAssertEqual(try parts([restart, agent(), agent()]).changeSummary(from: before), "Added to the plan")
        XCTAssertEqual(try parts([restart, agent()]).changeSummary(from: try parts([restart, agent(), agent()])),
                       "Took part of the plan out")
        XCTAssertEqual(try parts([restart, agent(["agent": "codex"])]).changeSummary(from: before), "Changed the agent")
        XCTAssertEqual(try parts([restart, agent()]).changeSummary(from: before), "Nothing changed")
        XCTAssertEqual(try parts([agent(), agent()]).changeSummary(from: before),
                       "Changed the project, where it runs, the name, the agent, the model, when, the steps and the prompt")
        XCTAssertEqual(try parts([restart, agent(["where": "worktree", "agent": "codex", "label": "talk"])])
            .changeSummary(from: before), "Changed where it runs, the name and the agent")
    }
}
