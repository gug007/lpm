import XCTest
@testable import LpmMobile

/// The desktop's rows.test.ts and workTally.test.ts on subagents sent off together,
/// a finished turn's edits as one line, its work by kind and its reply's meta.
final class ConversationGroupsTests: XCTestCase {
    private let now = Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 2, hour: 12))!

    private func entry(_ fields: [String: Any]) -> ConversationItem { ConversationItem(fields)! }

    private func prompt(_ id: String, turn: [String: Any]? = nil) -> ConversationItem {
        var fields: [String: Any] = ["id": id, "kind": "prompt", "text": id]
        if let turn { fields["turn"] = turn }
        return entry(fields)
    }

    private func text(_ id: String, at minutes: Double? = nil) -> ConversationItem {
        var fields: [String: Any] = ["id": id, "kind": "text", "text": id]
        if let minutes { fields["at"] = now.timeIntervalSince1970 * 1000 + minutes * 60_000 }
        return entry(fields)
    }

    private func tool(_ id: String, _ what: String, _ extra: [String: Any] = [:]) -> ConversationItem {
        let fields: [String: Any] = ["id": id, "kind": "tool", "what": what, "verb": "Ran", "state": "done"]
        return entry(fields.merging(extra) { $1 })
    }

    private func agent(_ id: String, _ state: String = "done") -> ConversationItem {
        tool(id, "other", ["subject": id, "state": state, "agent": ["kind": "Explore", "steps": 3]])
    }

    private func edit(_ id: String, _ path: String, state: String = "done") -> ConversationItem {
        tool(id, "edit", ["path": path, "state": state, "added": 2, "removed": 1])
    }

    private func rows(_ items: [ConversationItem], live: Bool = false) -> [ConversationRow] {
        ConversationRow.rows(items, live: live, now: now)
    }

    private func work(_ row: ConversationRow?) -> ConversationWork? {
        if case .work(let work)? = row { return work }
        return nil
    }

    func testPutsSubagentsSentOffTogetherOnOneCard() {
        let items = [prompt("p"), agent("a1"), agent("a2"), agent("a3"), tool("r1", "read"), agent("a4")]
        let drawn = rows(items, live: true)
        XCTAssertEqual(drawn.map(\.id), ["p", "agents:a1", "steps:r1", "a4"])
        XCTAssertEqual(drawn[1], .agents([items[1], items[2], items[3]]))
        XCTAssertTrue(drawn[1].holds("a2"))
        XCTAssertEqual(drawn[3], .agent(items[5]))
    }

    func testMergesAFinishedTurnsEditsIntoOneLineButNotTheLiveOnes() {
        let items = [prompt("p"), edit("e1", "a.ts"), edit("e2", "a.ts"), edit("e3", "b.ts", state: "failed"),
                     edit("e4", "c.ts"), tool("x1", "run")]
        let done = rows(items + [text("t")])
        guard case .steps(let steps, _)? = work(done[1])?.rows.first else { return XCTFail("no steps") }
        XCTAssertEqual(steps.map(\.id), ["edits:e1", "e3", "e4", "x1"])
        XCTAssertEqual(steps.first, .edits([items[1], items[2]]))
        guard case .steps(let live, _)? = rows(items, live: true).last else { return XCTFail("no steps") }
        XCTAssertEqual(live.map(\.id), ["e1", "e2", "e3", "e4", "x1"])
    }

    func testAddsUpMergedEditsByFile() {
        let sum = ConversationEditsSum([edit("e1", "a.ts"), edit("e2", "a.ts"), edit("e3", "b.ts"), tool("e4", "edit")])
        XCTAssertEqual(sum.files, 3)
        XCTAssertEqual(sum.added, 6)
        XCTAssertEqual(sum.removed, 3)
        XCTAssertEqual(sum.label, "Edited 3 files")
        XCTAssertEqual(ConversationEditsSum([edit("e1", "a.ts")]).label, "Edited 1 file")
    }

    func testSaysHowSubagentsSentOffTogetherStand() {
        XCTAssertEqual(agentsStatus([agent("a1", "running"), agent("a2", "running")], live: true), "2 running")
        XCTAssertEqual(agentsStatus([agent("a1", "running"), agent("a2", "failed")], live: false), "1 failed, 1 stopped")
        XCTAssertEqual(agentsStatus([agent("a1"), agent("a2")], live: false), "all done")
        let away = tool("a3", "other", ["note": "in the background", "agent": ["kind": "Explore"]])
        XCTAssertEqual(agentsStatus([away, agent("a1")], live: false), "1 running")
    }

    func testTalliesATurnsWorkByKindCountingAgentsAndEditedFiles() {
        let items = [
            prompt("p"), agent("a"), tool("r1", "read"), tool("r2", "read"), tool("s", "search"),
            edit("e1", "a.ts"), edit("e2", "a.ts"), edit("e3", "b.ts"), tool("x", "run"),
            tool("w", "other"), tool("k", "think"), tool("todo", "other", ["todos": [["text": "a", "state": "done"]]]),
            text("t"),
        ]
        let tally = work(rows(items)[1])
        XCTAssertEqual(tally?.parts.map(\.text), ["1 agent", "read 2", "searched 1", "edited 2", "ran 1", "1 more"])
    }

    func testNamesTheWorksPartsLeavingOutWhatsNone() {
        let parts = [ConversationWorkPart(.agents, 1), ConversationWorkPart(.read, 3),
                     ConversationWorkPart(.searched, 0), ConversationWorkPart(.edited, 5), ConversationWorkPart(.ran, 2)]
        XCTAssertEqual(parts.compactMap { $0?.text }, ["1 agent", "read 3", "edited 5", "ran 2"])
        XCTAssertEqual([ConversationWorkPart(.agents, 2), ConversationWorkPart(.other, 4)].compactMap { $0?.text },
                       ["2 agents", "4 more"])
        XCTAssertEqual(ConversationWorkPart.Kind.allCases.map(\.icon),
                       ["cpu", "doc.text", "magnifyingglass", "pencil", "terminal", "ellipsis"])
    }

    func testGivesAFinishedTurnsReplyItsMetaAndTheLiveOneNone() {
        let items = [prompt("p", turn: ["model": "claude-fable-5-2", "effort": "high"]), tool("r", "read"),
                     text("t", at: 5)]
        guard case .reply(_, _, let meta)? = rows(items).last else { return XCTFail("no reply") }
        XCTAssertEqual(meta?.turn?.model, "claude-fable-5-2")
        XCTAssertEqual(meta?.turn?.effort, "high")
        XCTAssertNotNil(meta?.at)
        XCTAssertFalse(rows(items, live: true).contains { if case .reply = $0 { return true } else { return false } })
    }
}
