import XCTest
@testable import LpmMobile

/// The desktop's src/conversation/rows.test.ts, on the phone's rows.
final class ConversationRowsTests: XCTestCase {
    private let now = Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 2, hour: 12))!

    private func at(_ minutes: Double) -> Double { now.timeIntervalSince1970 * 1000 + minutes * 60_000 }

    private func entry(_ fields: [String: Any], _ minutes: Double?) -> ConversationItem {
        var fields = fields
        if let minutes { fields["at"] = at(minutes) }
        return ConversationItem(fields)!
    }

    private func prompt(_ id: String, _ minutes: Double? = nil) -> ConversationItem {
        entry(["id": id, "kind": "prompt", "text": id], minutes)
    }

    private func text(_ id: String, _ minutes: Double? = nil) -> ConversationItem {
        entry(["id": id, "kind": "text", "text": id], minutes)
    }

    private func notice(_ id: String, _ words: String) -> ConversationItem {
        entry(["id": id, "kind": "notice", "text": words], nil)
    }

    private func tool(_ id: String, _ what: String, _ extra: [String: Any] = [:]) -> ConversationItem {
        let fields: [String: Any] = ["id": id, "kind": "tool", "what": what, "verb": "Read", "state": "done"]
        return entry(fields.merging(extra) { $1 }, nil)
    }

    private func rows(_ items: [ConversationItem], live: Bool = false, splitAt: String? = nil) -> [ConversationRow] {
        ConversationRow.rows(items, live: live, now: now, splitAt: splitAt)
    }

    private func ids(_ items: [ConversationItem], live: Bool = false) -> [String] {
        rows(items, live: live).map(\.id)
    }

    private func steps(_ row: ConversationRow) -> [String]? {
        if case .steps(let steps, _) = row { return steps.map(\.id) }
        return nil
    }

    private func work(_ row: ConversationRow) -> ConversationWork? {
        if case .work(let work) = row { return work }
        return nil
    }

    private func todos(_ n: Int) -> [[String: Any]] { [["text": "step \(n)", "state": "active"]] }

    func testFoldsARunOfReadsAndSearchesAndLeavesOneOnItsOwn() {
        let items = [prompt("p"), tool("r1", "read"), tool("s1", "search"), text("t"), tool("r2", "read")]
        XCTAssertEqual(ids(items, live: true), ["p", "steps:r1", "t", "steps:r2"])
        let drawn = rows(items, live: true)
        XCTAssertEqual(steps(drawn[1]), ["lookups:r1"])
        XCTAssertEqual(steps(drawn[3]), ["r2"])
    }

    func testKeepsAThoughtBetweenReadsInTheirRunAndOutOfTheTurnsCount() {
        let think = { (id: String) in self.tool(id, "think", ["verb": "Thought for 9s"]) }
        let items = [prompt("p"), think("k0"), tool("r1", "read"), think("k1"), tool("r2", "read"), tool("e1", "edit")]
        let drawn = rows(items, live: true)
        XCTAssertEqual(steps(drawn[1]), ["k0", "lookups:r1", "e1"])
        if case .steps(let run, _) = drawn[1], case .lookups(let calls) = run[1] {
            XCTAssertEqual(calls.map(\.id), ["r1", "k1", "r2"])
        } else {
            XCTFail("no lookups")
        }
        XCTAssertEqual(lookupsLabel([tool("r1", "read"), think("k1")], live: false), "Read 1 file")
        let lone = rows([prompt("p"), tool("r1", "read"), think("k1"), tool("e1", "edit")], live: true)
        XCTAssertEqual(steps(lone[1]), ["r1", "k1", "e1"])
        let done = rows(items + [text("t", 0)])
        XCTAssertEqual(work(done[1])?.parts.map(\.text), ["read 2"])
        XCTAssertFalse(ids([prompt("p"), think("k0"), text("a"), think("k1"), text("b")]).contains("work:p"))
    }

    func testFoldsCommandsRunOneAfterAnotherOnceOverTheRunningOneOnItsOwnLine() {
        let run = { (id: String, extra: [String: Any]) in self.tool(id, "run", ["verb": "Ran"].merging(extra) { $1 }) }
        let think = tool("k1", "think", ["verb": "Thought for 20s"])
        let items = [prompt("p"), run("x1", [:]), run("x2", ["state": "failed"]), think, run("x3", [:]),
                     run("x4", ["verb": "Running", "state": "running"])]
        let drawn = rows(items, live: true)
        XCTAssertEqual(steps(drawn[1]), ["commands:x1", "x4"])
        if case .steps(let steps, _) = drawn[1], case .commands(let calls) = steps[0] {
            XCTAssertEqual(calls.map(\.id), ["x1", "x2", "k1", "x3"])
            XCTAssertEqual(commandsLabel(calls), "Ran 3 commands")
        } else {
            XCTFail("no commands")
        }
        let lone = rows([prompt("p"), run("x1", [:]), think, tool("r1", "read")], live: true)
        XCTAssertEqual(steps(lone[1]), ["x1", "k1", "r1"])
        let split = rows([prompt("p"), run("x1", [:]), run("x2", [:]), run("x3", [:]), run("x4", [:])], live: true,
                         splitAt: "x3")
        XCTAssertEqual(split.map(steps), [nil, ["commands:x1"], ["commands:x3"]])
    }

    func testPutsNeighbouringStepsOnOneCardASubagentOnItsOwn() {
        let items = [
            prompt("p"), tool("e1", "edit"), tool("x1", "run"), tool("r1", "read"), tool("r2", "read"),
            tool("a1", "other", ["agent": ["kind": "Explore"]]), tool("e2", "edit"),
        ]
        let drawn = rows(items, live: true)
        XCTAssertEqual(drawn.map(\.id), ["p", "steps:e1", "a1", "steps:e2"])
        XCTAssertEqual(steps(drawn[1]), ["e1", "x1", "lookups:r1"])
        guard case .agent = drawn[2] else { return XCTFail("a subagent's card") }
    }

    func testBreaksARunWhereTheReadersNewEntriesStart() {
        let items = [prompt("p"), tool("e1", "edit"), tool("e2", "edit"), tool("e3", "edit")]
        XCTAssertEqual(rows(items, live: true, splitAt: "e2").map(\.id), ["p", "steps:e1", "steps:e2"])
    }

    func testFoldsAFinishedTurnsWorkUpToItsAnswerAndLeavesTheLiveOneOpen() {
        let items = [
            prompt("p", 0), text("t0", 1), tool("e1", "edit", ["path": "a.ts", "at": at(2)]),
            tool("x1", "run", ["at": at(3)]), text("t", 4),
        ]
        XCTAssertEqual(ids(items, live: true), ["p", "t0", "steps:e1", "t"])
        let drawn = rows(items)
        XCTAssertEqual(drawn.map(\.id), ["p", "work:p", "t"])
        let folded = work(drawn[1])
        XCTAssertEqual(folded?.turn, "p")
        XCTAssertEqual(folded?.worked, 240)
        XCTAssertEqual(folded?.parts.map(\.text), ["edited 1", "ran 1"])
        XCTAssertEqual(folded?.rows.map(\.id), ["t0", "steps:e1"])
    }

    func testCountsTheStepsAFinishedTurnLeftFailedAndThosePutRight() {
        func run(_ id: String, _ subject: String, _ state: String) -> ConversationItem {
            tool(id, "run", ["subject": subject, "state": state])
        }
        let items = [prompt("p"), run("x1", "npm test", "failed"), run("x2", "npm run lint", "failed"),
                     run("x3", "npm test", "done"), text("t")]
        let done = work(rows(items)[1])
        XCTAssertEqual(done?.failures.failedLabel, "1 failed")
        XCTAssertEqual(done?.failures.fixedLabel, "1 retried")
        XCTAssertEqual(done?.failures.stuck, false)
        XCTAssertEqual(done?.allFailed, false)
        let none = work(rows([prompt("p"), run("x1", "npm test", "failed"), run("x2", "npm run lint", "failed"),
                              text("t")])[1])
        XCTAssertEqual(none?.allFailed, true)
        XCTAssertEqual(none?.failures.stuck, true)
    }

    func testIsStuckOnAFailureOnlyWhileNoStepAfterItWorked() {
        func stuck(_ turn: ConversationItem...) -> Bool {
            ConversationFailures(markFailures(turn).compactMap(\.tool)).stuck
        }
        let failed = tool("x1", "run", ["subject": "npm test", "state": "failed"])
        let worked = tool("x2", "run", ["subject": "ls", "state": "done"])
        XCTAssertTrue(stuck(failed))
        XCTAssertFalse(stuck(failed, worked))
        XCTAssertTrue(stuck(worked, failed))
        XCTAssertTrue(stuck(failed, worked, tool("x3", "run", ["subject": "npm run lint", "state": "failed"])))
        XCTAssertTrue(stuck(failed, tool("k", "think", ["state": "done"])))
        XCTAssertTrue(stuck(failed, tool("d", "other", ["todos": [], "state": "done"])))
        XCTAssertTrue(stuck(failed, tool("x4", "run", ["subject": "ls", "state": "running"])))
    }

    func testMarksAFailedCallALaterRunOfTheSameStepPutRightAsRetriedInTheLiveTurnToo() {
        func run(_ id: String, _ subject: String, _ state: String) -> ConversationItem {
            tool(id, "run", ["subject": subject, "state": state])
        }
        func retried(_ drawn: [ConversationRow]) -> [String: Bool] {
            let calls = drawn.flatMap { row -> [ConversationItem] in
                switch row {
                case .steps(let steps, _): return steps.flatMap(\.calls)
                case .work(let work): return work.rows.flatMap { row -> [ConversationItem] in
                    if case .steps(let steps, _) = row { return steps.flatMap(\.calls) }
                    return []
                }
                default: return []
                }
            }
            return Dictionary(uniqueKeysWithValues: calls.compactMap { item in item.tool.map { (item.id, $0.retried) } })
        }
        let items = [prompt("p"), run("x1", "npm test", "failed"), run("x2", "npm run lint", "failed"),
                     run("x3", "npm test", "done")]
        XCTAssertEqual(retried(rows(items, live: true)), ["x1": true, "x2": false, "x3": false])
        // Only a later run in the same turn puts a failure right.
        let later = [prompt("p"), run("x1", "npm test", "failed"), text("t"), prompt("q"), run("x2", "npm test", "done")]
        XCTAssertEqual(retried(rows(later))["x1"], false)
        // A call stays failed; only how it draws changes.
        let marked = markFailures(items)
        XCTAssertEqual(marked[1].tool?.state, .failed)
        XCTAssertEqual(marked[1].tool?.retried, true)
        XCTAssertEqual(marked[1].tool?.gotPast, false)
        XCTAssertEqual(marked[2].tool?.gotPast, true)
        XCTAssertEqual(marked[3], items[3])
    }

    func testKeepsAReplyWrittenInPiecesOutOfTheFoldAsOneEntry() {
        let items = [prompt("p"), text("t0"), tool("e1", "edit"), tool("x1", "run"), text("t1"), text("t2")]
        let drawn = rows(items)
        XCTAssertEqual(drawn.map(\.id), ["p", "work:p", "t2"])
        XCTAssertEqual(work(drawn[1])?.rows.map(\.id), ["t0", "steps:e1"])
        XCTAssertEqual(drawn[2], .reply(items[5], lead: [items[4]]))
        XCTAssertTrue(drawn[2].holds("t1"))
        XCTAssertEqual(ids(items, live: true), ["p", "t0", "steps:e1", "t1", "t2"])
    }

    func testStartsATurnWhereTeammatesMessagesWakeTheAgentWhichKeepsItsStats() {
        let woke = entry(["id": "w", "kind": "teammate", "turn": ["model": "claude-opus-5-5"],
                          "messages": [["from": "ios-port", "color": "blue", "state": "finished", "text": "Tests pass."]]], 4)
        let items = [prompt("p1", 0), tool("e1", "edit"), tool("x0", "run"), text("t1", 3), woke,
                     tool("x1", "run"), tool("x2", "run"), text("t2", 5)]
        XCTAssertEqual(ids(items, live: true), ["p1", "work:p1", "t1", "w", "steps:x1", "t2"])
        let done = rows(items)
        XCTAssertTrue(done.map(\.id).contains("work:w"))
        guard case .reply(_, _, let meta) = done.first(where: { $0.id == "t2" }) else { return XCTFail("no reply") }
        XCTAssertEqual(meta?.turn?.model, "claude-opus-5-5")
        XCTAssertNil(livePlan(items + [tool("d", "other", ["todos": []])]))
        XCTAssertEqual(woke.preview, "ios-port: Tests pass.")
        XCTAssertNil(ConversationItem(["id": "e", "kind": "teammate", "messages": []]))
        guard case .teammate(let messages) = entry(["id": "u", "kind": "teammate",
                                                     "messages": [["from": "", "state": "later", "color": "teal"]]], nil).kind
        else { return XCTFail("not a teammate's") }
        XCTAssertEqual(messages[0].name, "Teammate")
        XCTAssertEqual(messages[0].state, .message)
    }

    func testStartsATurnWhereBackgroundWorkThatEndedWakesTheAgentSoTheAnswerBeforeItStaysOut() {
        let back = entry(["id": "b", "kind": "notice", "notice": "background", "text": "Background command finished",
                          "turn": ["model": "claude-opus-5-5"]], 4)
        XCTAssertEqual(back.kind, .notice("Background command finished", .background))
        let items = [prompt("p1", 0), text("started", 1), prompt("p2", 2), text("four", 3), back,
                     tool("x1", "run"), tool("x2", "run"), text("t2", 5)]
        let done = rows(items)
        XCTAssertEqual(done.map(\.id), ["p1", "started", "p2", "four", "b", "work:b", "t2"])
        let replies = done.compactMap { row -> (String, String?)? in
            if case .reply(let item, _, let meta) = row { return (item.id, meta?.turn?.model) }
            return nil
        }
        XCTAssertEqual(replies.map(\.0), ["started", "four", "t2"])
        XCTAssertEqual(replies.map(\.1), [nil, nil, "claude-opus-5-5"])
        XCTAssertEqual(ids(Array(items.prefix(5)), live: true).last, "b")
    }

    func testMarksAFinishedTurnsLastWordsAsItsReplyAndTheLiveTurnsNone() {
        let items = [prompt("p1"), text("t0"), tool("e1", "edit"), text("t1"), prompt("p2"), text("t2")]
        func replies(live: Bool) -> [String] {
            rows(items, live: live).compactMap { row in
                if case .reply = row { return row.id }
                return nil
            }
        }
        XCTAssertEqual(replies(live: true), ["t1"])
        XCTAssertEqual(replies(live: false), ["t1", "t2"])
    }

    func testFoldsUpToTheLastStepWhenATurnEndedWithoutWordsAndNotALoneStep() {
        let ended = [prompt("p"), tool("e1", "edit"), tool("e2", "edit"), notice("n", "Interrupted")]
        XCTAssertEqual(ids(ended), ["p", "work:p", "n"])
        XCTAssertEqual(ids([prompt("p"), tool("e1", "edit"), text("t")]), ["p", "steps:e1", "t"])
    }

    func testSaysWhatATurnCameToOnItsRepliesLineAndUnderATurnWithNoReply() {
        let edit = { (id: String) in self.tool(id, "edit", ["path": "\(id).ts", "added": 1, "at": self.at(2)]) }
        let drawn = rows([prompt("p", 0), edit("a"), text("t", 3)])
        XCTAssertFalse(drawn.map(\.id).contains("turnEnd:p"))
        guard case .reply(_, _, let meta) = drawn.last else { return XCTFail("the reply") }
        XCTAssertEqual(meta?.worked, 180)
        XCTAssertEqual(meta?.changes?.files.map(\.path), ["a.ts"])
        XCTAssertEqual(meta?.workLine, false)
        guard case .reply(_, _, let folded) = rows([prompt("p", 0), edit("a"), edit("b"), text("t", 3)]).last else {
            return XCTFail("the folded turn's reply")
        }
        XCTAssertEqual(folded?.workLine, true)
        let silent = rows([prompt("p", 0), edit("a"), edit("b")])
        guard case .turnEnd(let end) = silent.last else { return XCTFail("the turn's end") }
        XCTAssertNil(end.worked)
        XCTAssertEqual(end.changes?.files.count, 2)
    }

    func testRecapsAStoppedTurnsToDosEditsAndWhatWasNextAtTheStop() {
        let list: [[String: Any]] = [["text": "Read it", "state": "done"], ["text": "Lock it", "state": "active"],
                                     ["text": "Test it", "state": "pending"]]
        let stop = entry(["id": "n", "kind": "notice", "text": "Interrupted", "notice": "interrupted"], nil)
        let items = [prompt("p", 0), tool("d", "other", ["todos": list]),
                     tool("e", "edit", ["path": "a.ts", "added": 2, "at": at(1)]), text("t", 2), stop]
        let drawn = rows(items)
        guard case .stopped(_, let recap) = drawn.last else { return XCTFail("the recap") }
        XCTAssertEqual(recap.prompt?.id, "p")
        XCTAssertEqual(recap.todos?.done, 1)
        XCTAssertEqual(recap.todos?.total, 3)
        XCTAssertEqual(recap.next, "Lock it")
        XCTAssertEqual(recap.changes?.files.map(\.path), ["a.ts"])
        guard case .reply(_, _, let meta) = drawn.first(where: { $0.id == "t" }) else { return XCTFail("the reply") }
        XCTAssertNil(meta?.changes)
        XCTAssertFalse(drawn.map(\.id).contains("turnEnd:p"))
        let plain = rows([prompt("p", 0), tool("r", "run"), stop])
        XCTAssertEqual(plain.last?.id, "n")
        if case .stopped = plain.last { XCTFail("nothing to recap") }
    }

    func testPinsTheLiveTurnsNewestToDoListAndLeavesAFinishedTurnItsLast() {
        let items = [
            prompt("p"), tool("d1", "other", ["todos": todos(1)]), tool("e1", "edit"),
            tool("d2", "other", ["todos": todos(2)]), tool("e2", "edit"),
        ]
        XCTAssertEqual(ids(items, live: true), ["p", "steps:e1"])
        XCTAssertEqual(livePlan(items), [ConversationTodo(text: "step 2", state: .active)])
        XCTAssertNil(livePlan(items + [prompt("p2")]))
        let done = rows(items + [text("t")])
        XCTAssertEqual(work(done[1])?.rows.map(\.id), ["steps:e1", "d2", "steps:e2"])
        XCTAssertEqual(work(done[1])?.parts, [])
    }

    func testShowsNoPlanOnceTheToDoListIsEmptied() {
        let items = [
            prompt("p"), tool("d1", "other", ["todos": todos(1)]), tool("e1", "edit"),
            tool("d2", "other", ["todos": [[String: Any]]()]), tool("e2", "edit"),
        ]
        XCTAssertNil(livePlan(items))
        let done = rows(items + [text("t")])
        XCTAssertEqual(work(done[1])?.rows.map(\.id), ["steps:e1"])
    }

    func testMarksAPromptOverAnHourAfterWhatCameBeforeUnlessTheDayChanged() {
        let items = [prompt("p1", 0), text("t1", 1), prompt("p2", 125), text("t2", 126)]
        let drawn = rows(items, live: true)
        XCTAssertEqual(drawn.map(\.id), ["p1", "t1", "gap:p2", "p2", "t2"])
        XCTAssertEqual(drawn[2], .gap(hours: 2, first: "p2"))
        XCTAssertFalse(ids([prompt("p1", 0), text("t1", 30), prompt("p2", 80)], live: true).contains("gap:p2"))
    }

    func testDoesntTimeATurnByTheStartOfAStepThatRanOnIntoTheNext() {
        let run = { (id: String, minutes: Double) in self.tool(id, "run", ["at": self.at(minutes)]) }
        let drawn = rows([prompt("p1", 0), text("t", 1), run("a", 2), prompt("p2", 4), text("t2", 5)])
        let worked = drawn.compactMap { row -> TimeInterval? in
            guard case .reply(_, _, let meta) = row else { return nil }
            return meta?.worked
        }
        XCTAssertEqual(worked, [60])
        let folded = rows([prompt("p1", 0), tool("e", "edit"), run("x", 2), prompt("p2", 4)])
        guard case .work(let work) = folded[1] else { return XCTFail("the work") }
        XCTAssertNil(work.worked)
    }

    func testEndsTheLastTurnOnlyOnceTheAgentStoppedAndNotOneAPromptWasSentInto() {
        let run = { (id: String, minutes: Double) in self.tool(id, "run", ["at": self.at(minutes)]) }
        let items = [prompt("p1", 0), run("r1", 3), prompt("p2", 4), run("r2", 5)]
        XCTAssertEqual(ids(items, live: true), ["p1", "steps:r1", "p2", "steps:r2"])
        XCTAssertEqual(rows(items).last, .turnEnd(ConversationTurnEnd(turn: "p2", worked: 60, changes: nil)))
    }

    func testAStoppedTurnSaysItsTimeOnlyAtTheStop() {
        let items = ["prompt", "tool", "notice"].enumerated().map { n, kind in
            ConversationItem(["id": kind, "kind": kind, "text": "Interrupted", "notice": "interrupted",
                              "what": "run", "verb": "Ran", "state": "failed", "at": Double(n) * 6_000])!
        }
        XCTAssertEqual(rows(items).last?.id, "notice")
        XCTAssertFalse(rows(items).contains { if case .turnEnd = $0 { true } else { false } })
    }

    func testAddsADayDividerWhereTheDateChangesAndTheFirstOnlyWhenItIsntToday() {
        XCTAssertEqual(ids([prompt("p", 0), text("t", 1)], live: true), ["p", "t"])
        XCTAssertEqual(ids([prompt("p", -24 * 60), text("t", 1)], live: true), ["day:p", "p", "day:t", "t"])
    }

    func testNamesADayAgainOnceItsOver() {
        let calendar = Calendar.current
        let today = calendar.startOfDay(for: now)
        let midnights = Array(MidnightSchedule().entries(from: now, mode: .normal).prefix(3))
        XCTAssertEqual(midnights.map { calendar.dateComponents([.day], from: today, to: $0).day }, [0, 1, 2])
        XCTAssertEqual(ConversationDayDivider.label(today, now: midnights[0]), "Today")
        XCTAssertEqual(ConversationDayDivider.label(today, now: midnights[1]), "Yesterday")
        XCTAssertFalse(["Today", "Yesterday"].contains(ConversationDayDivider.label(today, now: midnights[2])))
        let time = now.formatted(date: .omitted, time: .shortened)
        XCTAssertEqual(conversationWhen(now, now: midnights[0]), time)
        XCTAssertEqual(conversationWhen(now, now: midnights[1]), "Yesterday \(time)")
    }

    func testAddsUpMoreThanOneEditByFile() {
        let edit = { (id: String, path: String, added: Int?, removed: Int?) -> ConversationItem in
            var extra: [String: Any] = ["path": path, "subject": (path as NSString).lastPathComponent]
            if let added { extra["added"] = added }
            if let removed { extra["removed"] = removed }
            return self.tool(id, "edit", extra)
        }
        XCTAssertNil(ConversationChanges([edit("a", "src/a.ts", 2, 1)][...]))
        let changes = ConversationChanges([edit("a", "src/a.ts", 2, 1), edit("b", "src/a.ts", 3, nil),
                                           edit("c", "b.ts", nil, nil)][...])
        let counted = changes?.files.map { file -> ConversationChanges.File in
            var file = file
            file.edits = []
            return file
        }
        XCTAssertEqual(counted, [
            ConversationChanges.File(path: "src/a.ts", name: "a.ts", added: 5, removed: 1),
            ConversationChanges.File(path: "b.ts", name: "b.ts", added: nil, removed: nil),
        ])
        XCTAssertEqual(changes?.files.map { $0.edits.map(\.id) }, [["a", "b"], ["c"]])
        let failed = tool("b", "edit", ["path": "b.ts", "state": "failed"])
        XCTAssertNil(ConversationChanges([edit("a", "a.ts", 1, nil), failed][...]))
    }

    func testSaysHowLongAfterAGapCameTheNextPrompt() {
        XCTAssertEqual(gapLabel(hours: 1), "An hour later")
        XCTAssertEqual(gapLabel(hours: 3), "3 hours later")
    }

    func testFindsAnEntryFoldedIntoATurnsWork() {
        let drawn = rows([prompt("p", 0), tool("r1", "read"), tool("e1", "edit"), text("t", 2)])
        XCTAssertEqual(drawn.first { $0.holds("r1") }?.id, "work:p")
        XCTAssertEqual(drawn.first { $0.holds("t") }?.id, "t")
    }

    func testCountsReadsAndSearches() {
        XCTAssertEqual(lookupsLabel([tool("a", "read"), tool("b", "read")], live: false), "Read 2 files")
        XCTAssertEqual(lookupsLabel([tool("a", "search"), tool("b", "search")], live: false), "Searched twice")
        XCTAssertEqual(lookupsLabel([tool("a", "read"), tool("b", "search")], live: false),
                       "Read 1 file, searched once")
        XCTAssertEqual(lookupsLabel([tool("a", "read"), tool("b", "search", ["state": "running"])], live: true),
                       "Searching…")
    }

    func testMatchesRowsBuiltAgainFromTheSameEntriesAndNotAChangedOne() {
        let items = [prompt("p", 0), tool("r1", "read"), tool("r2", "read"), text("t", 2)]
        XCTAssertEqual(rows(items), rows(items))
        let changed = rows(Array(items.prefix(3)) + [text("t", 3)])
        XCTAssertNotEqual(rows(items)[2], changed[2])
    }

    func testReadsToDosAndSubagentsLeniently() {
        let plan = tool("d", "other", ["todos": [["text": "a", "state": "done"], ["text": "b", "state": "later"]]])
        XCTAssertEqual(plan.tool?.todos, [ConversationTodo(text: "a", state: .done),
                                          ConversationTodo(text: "b", state: .pending)])
        let run = tool("a", "other", ["agent": ["kind": "Explore", "took": 185, "steps": 31, "report": "**Found** it"]])
        XCTAssertEqual(run.tool?.agent?.kind, "Explore")
        XCTAssertEqual(run.tool?.agent?.took, 185)
        XCTAssertEqual(run.tool?.agent?.steps, 31)
        XCTAssertNil(tool("e", "edit").tool?.agent)
        XCTAssertNil(tool("e", "edit").tool?.todos)
    }

    func testPreviewsTheNewestEntryInAFewWords() {
        XCTAssertEqual(text("t").preview, "t")
        XCTAssertEqual(entry(["id": "a", "kind": "text", "text": "\n**Done** now\nmore"], nil).preview, "Done now")
        XCTAssertEqual(tool("r", "read", ["subject": "page.tsx"]).preview, "Read page.tsx")
        let long = entry(["id": "p", "kind": "prompt", "text": String(repeating: "word ", count: 20)], nil).preview
        XCTAssertEqual(long.count, 40)
        XCTAssertTrue(long.hasSuffix("…"))
    }
}
