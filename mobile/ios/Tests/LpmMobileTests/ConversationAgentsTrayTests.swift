import XCTest
@testable import LpmMobile

/// The desktop's src/conversation/agentsTray.test.ts, on the phone's list of agents.
final class ConversationAgentsTrayTests: XCTestCase {
    private let away = "in the background"

    private func prompt(_ id: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "prompt", "text": "Go"])!
    }

    private func agent(_ id: String, state: String = "done", note: String = "",
                       run: [String: Any] = [:]) -> ConversationItem {
        ConversationItem(["id": id, "kind": "tool", "what": "other", "verb": "Started agent", "subject": "Agent \(id)",
                          "state": state, "note": note, "agent": run])!
    }

    func testCountsOneInTheBackgroundUntilItsBackAndOneInTheForegroundWhileLive() {
        XCTAssertTrue(ConversationAgentsTray.isOut(agent("a", note: away).tool!, live: false))
        XCTAssertFalse(ConversationAgentsTray.isOut(agent("a").tool!, live: true))
        XCTAssertTrue(ConversationAgentsTray.isOut(agent("a", state: "running").tool!, live: true))
        XCTAssertFalse(ConversationAgentsTray.isOut(agent("a", state: "running").tool!, live: false))
        XCTAssertFalse(ConversationAgentsTray.isOut(agent("a", note: away, run: ["ended": true]).tool!, live: true))
    }

    func testShowsOneInTheBackgroundAsRunningOnItsCardUntilItsBackUnlessItFailed() {
        XCTAssertTrue(ConversationAgentsTray.working(agent("a", note: away).tool!, live: false))
        XCTAssertFalse(ConversationAgentsTray.working(agent("a", state: "failed", note: away).tool!, live: true))
        XCTAssertFalse(ConversationAgentsTray.working(agent("a").tool!, live: true))
    }

    func testAStartedAgentsReportFollowsWhatItWasAskedUnlessItsCallAnswered() {
        let task = ConversationPart(label: "Task", style: .markdown, text: "List the exports")
        let report = ConversationPart(label: "Report", style: .markdown, text: "4 exports")
        XCTAssertEqual([task].reporting("4 exports"), [task, report])
        XCTAssertEqual([task].reporting(""), [task])
        let output = ConversationPart(label: "Output", style: .markdown, text: "Found 4")
        XCTAssertEqual([task, output].reporting("4 exports"), [task, output])
    }

    func testListsEveryAgentFromTheTurnTheEarliestOneOutWasSentIn() {
        XCTAssertEqual(ConversationAgentsTray.agents([prompt("p"), agent("a")], live: true), [])
        let items = [prompt("p0"), agent("old"), prompt("p1"), agent("a"), agent("b", note: away), prompt("p2"),
                     agent("c", note: away), agent("d", state: "failed")]
        let listed = ConversationAgentsTray.agents(items, live: true)
        XCTAssertEqual(listed.map(\.id), ["a", "b", "c", "d"])
        XCTAssertEqual(listed.map(\.state), [.back, .working, .working, .failed])
        XCTAssertEqual(ConversationAgentsTray.tally(listed), "2 working, 1 back, 1 failed")
    }

    func testTellsOneCutOffFromOneThatsBack() {
        let left = agent("a", state: "running", run: ["steps": 4])
        let quiet = agent("q", note: away, run: ["ended": true, "quiet": true])
        let finished = agent("f", note: away, run: ["ended": true])
        let state = { (item: ConversationItem, live: Bool) in ConversationAgentsTray.agent(item, live: live)?.state }
        XCTAssertEqual(state(left, false), .stopped)
        XCTAssertEqual(state(left, true), .working)
        XCTAssertEqual(state(quiet, true), .stopped)
        XCTAssertEqual(state(finished, true), .back)
        XCTAssertEqual(state(agent("b", state: "running", run: ["ended": true]), true), .back)
        XCTAssertEqual([left, quiet, finished, agent("b")].map { ConversationAgentsTray.hasReported($0.tool!) },
                       [false, false, false, true])
        XCTAssertEqual(ConversationAgentsTray.step(ConversationAgentsTray.agent(left, live: false)!), "Stopped · 4 steps")
        XCTAssertEqual(quiet.tool!.agentMeta(since: nil, running: false), "Agent · Stopped")
        let listed = ConversationAgentsTray.agents([prompt("p"), agent("w", note: away), left, quiet, agent("b")], live: false)
        XCTAssertEqual(ConversationAgentsTray.tally(listed), "1 working, 1 back, 2 stopped")
        XCTAssertEqual(agentsStatus([quiet, agent("b")], live: true), "1 stopped")
    }

    func testKeepsTheOnesAtWorkAndTheOneOpenThenFillsWithTheOnesBack() {
        let states: [TrayAgent.State] = [.back, .back, .working, .back, .back, .working, .back]
        let agents = states.enumerated().map { i, state in
            TrayAgent(id: "\(i + 1)", tool: agent("\(i + 1)").tool!, at: nil, state: state)
        }
        XCTAssertEqual(ConversationAgentsTray.shown(agents, open: "7", all: false).map(\.id), ["1", "2", "3", "6", "7"])
        XCTAssertEqual(ConversationAgentsTray.shown(agents, open: nil, all: true).count, 7)
    }

    func testCountsFromTheFirstSentAndWordsEachLine() {
        let first = Date(timeIntervalSince1970: 2)
        let agents = [TrayAgent(id: "a", tool: agent("a", run: ["now": "Reading api.ts"]).tool!, at: nil, state: .working),
                      TrayAgent(id: "b", tool: agent("b", run: ["steps": 9]).tool!, at: first, state: .back),
                      TrayAgent(id: "c", tool: agent("c", note: "Request timed out").tool!, at: .now, state: .failed),
                      TrayAgent(id: "d", tool: agent("d").tool!, at: nil, state: .working)]
        XCTAssertEqual(ConversationAgentsTray.since(agents), first)
        XCTAssertEqual(agents.map(ConversationAgentsTray.step),
                       ["Reading api.ts", "Back · 9 steps", "Failed · Request timed out", "Starting"])
    }

    func testSaysWhatMainIsAt() {
        let agents = [TrayAgent(id: "a", tool: agent("a").tool!, at: nil, state: .working),
                      TrayAgent(id: "b", tool: agent("b").tool!, at: nil, state: .back)]
        XCTAssertEqual(ConversationAgentsTray.mainStep(agents, busy: true, activity: "Waiting on 3 agents"),
                       "Waiting on 3 agents")
        XCTAssertEqual(ConversationAgentsTray.mainStep(agents, busy: true, activity: nil), "Working")
        XCTAssertEqual(ConversationAgentsTray.mainStep(agents, busy: false, activity: nil), "Waiting on 1 agent")
        XCTAssertEqual(ConversationAgentsTray.mainStep([agents[1]], busy: false, activity: nil), "All agents are back")
        XCTAssertEqual(ConversationAgentsTray.mainStep(agents, busy: false, asking: true, activity: nil),
                       "Waiting for your answer")
    }

    func testNamesTheKindMostAgentsShare() {
        let of = { (id: String, kind: String) in
            TrayAgent(id: id, tool: self.agent(id, run: kind.isEmpty ? [:] : ["kind": kind]).tool!, at: nil, state: .working)
        }
        XCTAssertEqual(ConversationAgentsTray.sharedKind([of("a", "Explore"), of("b", "general-purpose"), of("c", "Explore")]),
                       "Explore")
        XCTAssertEqual(ConversationAgentsTray.sharedKind([of("a", "general-purpose"), of("b", "Explore")]), "general-purpose")
        XCTAssertNil(ConversationAgentsTray.sharedKind([of("a", "")]))
    }

    func testWordsAMessageForAnAgent() {
        XCTAssertEqual(ConversationAgentsTray.forwarded(to: "Find callers", "Also tests"),
                       "Pass this message on to the \"Find callers\" agent with SendMessage, word for word:\n\nAlso tests")
    }

    func testAsksOnceForAMessagePassedOnBefore() {
        let before = ConversationAgentsTray.forwarded(to: "Find \"all\" callers", "Also tests\n\nand docs")
        XCTAssertEqual(ConversationAgentsTray.typed(before), "Also tests\n\nand docs")
        XCTAssertEqual(ConversationAgentsTray.forwarded(to: "Find callers", before),
                       ConversationAgentsTray.forwarded(to: "Find callers", "Also tests\n\nand docs"))
        XCTAssertEqual(ConversationAgentsTray.typed("Pass this message on to the team"), "Pass this message on to the team")
    }

    func testAWorkflowIsOutInTheBackgroundAndSaysSoWithNoChatOfItsOwn() {
        let workflow = agent("w", note: away, run: ["kind": "workflow", "now": "2 working · map-routes"]).tool!
        XCTAssertTrue(ConversationAgentsTray.isOut(workflow, live: false))
        XCTAssertFalse(workflow.agent!.hasChat)
        XCTAssertTrue(agent("a").tool!.agent!.hasChat)
        XCTAssertEqual(workflow.agentMeta(since: nil, running: false), "Workflow")
        XCTAssertEqual(agent("a", run: ["kind": "explore", "steps": 3]).tool!.agentMeta(since: nil, running: false),
                       "Explore agent · 3 steps")
    }
}
