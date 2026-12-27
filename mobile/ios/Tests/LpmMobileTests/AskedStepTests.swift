import XCTest
@testable import LpmMobile

/// The desktop's store/askedStep.test.ts, and how a running step reads by it.
@MainActor
final class AskedStepTests: XCTestCase {
    private func at(_ seconds: Double) -> Date { Date(timeIntervalSince1970: seconds) }

    private func run(_ id: String, state: String = "running", began: Double? = nil) -> ConversationItem {
        var fields: [String: Any] = ["id": id, "kind": "tool", "what": "run", "verb": "Running", "subject": "npm test",
                                     "state": state, "at": 1000.0]
        if let began { fields["began"] = began }
        return ConversationItem(fields)!
    }

    func testKeepsWhenAStepWasLetGoOn() {
        let store = AskedStepStore()
        store.note("t", "a", now: at(1))
        XCTAssertEqual(store.answered, [:])
        store.note("t", "b", now: at(5))
        XCTAssertEqual(store.answered, ["a": at(5)])
        store.note("t", nil, now: at(9))
        XCTAssertEqual(store.answered, ["a": at(5), "b": at(9)])
    }

    func testTakesAnAnswerBackWhenTheSameStepIsAskedAboutAgain() {
        let store = AskedStepStore()
        store.note("t", "a", now: at(1))
        store.note("t", nil, now: at(2))
        store.note("t", "a", now: at(3))
        XCTAssertEqual(store.answered, [:])
    }

    func testDoesntTakeACardPutAwayForAnAnswer() {
        let store = AskedStepStore()
        store.note("t", "a", now: at(1))
        store.forget("t")
        store.note("t", nil, now: at(2))
        XCTAssertEqual(store.answered, [:])
    }

    func testKeepsOnlyTheNewest() {
        let store = AskedStepStore()
        for step in 0..<30 { store.note("t", "s\(step)", now: at(Double(step))) }
        XCTAssertEqual(store.answered.count, 20)
        XCTAssertNil(store.answered["s0"])
        XCTAssertNotNil(store.answered["s28"])
    }

    func testOnlyTheLiveStepAskedAboutWaits() {
        let asked = AskedStep(id: "a")
        XCTAssertTrue(asked.waits(run("a"), live: true))
        XCTAssertFalse(asked.waits(run("a"), live: false))
        XCTAssertFalse(asked.waits(run("b"), live: true))
        XCTAssertFalse(asked.waits(run("a", state: "done"), live: true))
        XCTAssertFalse(AskedStep().waits(run("a"), live: true))
    }

    func testARunningEditShowsNoDiffWhileAnyStepIsAskedAbout() {
        XCTAssertTrue(AskedStep(id: "a").withholds(run("b").tool!))
        XCTAssertFalse(AskedStep(id: "a").withholds(run("b", state: "done").tool!))
        XCTAssertFalse(AskedStep().withholds(run("b").tool!))
    }

    func testItsClockCountsFromWhenItBeganElseTheAnswerElseTheCall() {
        let asked = AskedStep(answered: ["a": at(40)])
        XCTAssertEqual(asked.since(run("a", began: 50_000)), at(50))
        XCTAssertEqual(asked.since(run("a")), at(40))
        XCTAssertEqual(asked.since(run("b")), at(1))
    }

    func testACommandSaysHowLongItTook() {
        XCTAssertEqual(ConversationItem(["id": "a", "kind": "tool", "what": "run", "verb": "Ran", "subject": "npm test",
                                         "state": "done", "took": 72])?.tool?.took, 72)
        XCTAssertNil(run("a").tool?.took)
    }
}
