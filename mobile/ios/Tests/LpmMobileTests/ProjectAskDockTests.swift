import XCTest
@testable import LpmMobile

final class ProjectAskDockTests: XCTestCase {
    private let viewport = CGRect(x: 0, y: 100, width: 400, height: 600)

    private func agent(_ id: String, _ state: AgentState = .needsYou, since: Int? = nil,
                       terminal: String? = "t") -> ProjectAgentRow {
        ProjectAgentRow(id: id, state: state, title: id, provider: "Claude", terminalId: terminal, since: since)
    }

    private func ask(_ id: String, since: Int? = nil) -> ProjectAsk {
        ProjectAsk(id: id, project: id, label: id, machine: nil, agent: agent(id, since: since), terminal: "t-\(id)")
    }

    private func row(_ id: String, asks: [ProjectAsk] = []) -> ListEdgeRow {
        ListEdgeRow(id: id, states: asks.map { _ in .needsYou }, asks: asks)
    }

    private func out(_ rows: [ListEdgeRow], inView: Set<String>, cut: [String: ListEnd] = [:]) -> AsksOutOfView {
        AsksOutOfView(rows: rows, inView: inView, cut: cut)
    }

    private func place(_ y: CGFloat, height: CGFloat = 100) -> ListRowPlace {
        ListRowPlace(row: CGRect(x: 0, y: y, width: 400, height: height), viewport: viewport)
    }

    // MARK: Which agents ask

    func testOnlyAgentsWaitingInATabAsk() {
        var seen = agent("seen")
        seen.seenAt = 1
        let project = Project(["name": "api"])
        let asks = ProjectAsk.all(project, agents: [agent("a"), agent("b", .working), agent("c", terminal: nil), seen])
        XCTAssertEqual(asks.map(\.agent.id), ["a"])
        XCTAssertEqual(asks.first?.id, ListEdgeRow.agentID("a", project: "api"))
    }

    func testAnAgentWhoseTabIsBesideTheListAsksNothingHere() {
        let both = row("g:1", asks: [ask("a"), ask("b")])
        XCTAssertEqual(both.leavingOut("t-a").asks.map(\.id), ["b"])
        XCTAssertEqual(both.leavingOut(nil), both)
    }

    // MARK: Where a row sits

    func testARowCountsAsCutOnceAnyOfItIsHidden() {
        XCTAssertNil(place(100).cut)
        XCTAssertNil(place(600).cut)
        XCTAssertEqual(place(90).cut, .above)
        XCTAssertTrue(place(90).inView)
        XCTAssertEqual(place(620).cut, .below)
        XCTAssertTrue(place(620).inView)
        XCTAssertFalse(place(660).inView)
        XCTAssertEqual(place(660).cut, .below)
    }

    func testAFractionOfAPointCutsNothing() {
        XCTAssertNil(place(99.6).cut)
        XCTAssertNil(place(600.4).cut)
    }

    func testARowTallerThanTheListGoesByItsMiddle() {
        XCTAssertNil(place(50, height: 700).cut)
        XCTAssertEqual(place(-300, height: 700).cut, .above)
        XCTAssertEqual(place(400, height: 700).cut, .below)
    }

    // MARK: Which end an ask is past

    func testRowsOffTheDisplayGoByTheListsOrder() {
        let rows = [row("a", asks: [ask("a")]), row("b"), row("c"), row("d", asks: [ask("d")])]
        let out = out(rows, inView: ["b", "c"])
        XCTAssertEqual(out.above, ["a"])
        XCTAssertEqual(out.below, ["d"])
    }

    func testARowCutOffCountsThoughItsMiddleShows() {
        let rows = [row("a", asks: [ask("a")]), row("b")]
        XCTAssertEqual(out(rows, inView: ["a", "b"], cut: ["a": .above]).above, ["a"])
        XCTAssertEqual(out(rows, inView: ["a", "b"]), out(rows, inView: []))
    }

    func testAFoldedHeaderSpeaksForEveryAskUnderIt() {
        let rows = [row("g:1", asks: [ask("a"), ask("b")]), row("c")]
        XCTAssertEqual(out(rows, inView: ["c"]).above, ["a", "b"])
    }

    func testOnTheUsageRowsEveryAskIsAbove() {
        let rows = [row("a", asks: [ask("a")])]
        XCTAssertEqual(out(rows, inView: [ListEdgeRow.usageID("x")]).above, ["a"])
        XCTAssertEqual(out(rows, inView: [ListEdgeRow.pinnedID("x")]).below, ["a"])
    }

    func testTheKeyboardMovesNoAskThereWasAsItCameUp() {
        var before = out([], inView: [])
        before.above = ["typed in its dock"]
        var now = out([], inView: [])
        now.below = ["typed in its row", "new"]
        let held = now.holding(before, of: ["typed in its dock", "typed in its row"])
        XCTAssertEqual(held.above, ["typed in its dock"])
        XCTAssertEqual(held.below, ["new"])
    }

    // MARK: What docks

    private func docks(_ asks: [ProjectAsk], above: Set<String> = [], below: Set<String> = [],
                       current: String? = nil, folded: Bool = false) -> [AskDock] {
        var out = out([], inView: [])
        out.above = above
        out.below = below
        return AskDock.docks(asks, out: out, current: current, folded: folded)
    }

    func testAnAskInViewDocksNowhere() {
        XCTAssertEqual(docks([ask("a")]), [])
    }

    func testTheLongestWaitComesFirstAndTheNextIsAStepAway() throws {
        let asks = [ask("new", since: 30), ask("unknown"), ask("old", since: 10)]
        let first = try XCTUnwrap(docks(asks, below: ["new", "old", "unknown"]).first)
        XCTAssertEqual([first.ask.id, first.next], ["old", "new"])
        XCTAssertEqual([first.index, first.count], [0, 3])
        XCTAssertTrue(first.open)

        let last = try XCTUnwrap(docks(asks, below: ["new", "old", "unknown"], current: "unknown").first)
        XCTAssertEqual([last.ask.id, last.next], ["unknown", "old"])
        XCTAssertEqual(last.index, 2)
    }

    func testOneEndOpensAtATime() {
        let asks = [ask("a", since: 20), ask("b", since: 10)]
        let both = docks(asks, above: ["a"], below: ["b"])
        XCTAssertEqual(both.map(\.end), [.above, .below])
        XCTAssertEqual(both.map(\.open), [false, true])
        XCTAssertEqual(docks(asks, above: ["a"], below: ["b"], current: "a").map(\.open), [true, false])
    }

    func testFoldedDocksStayInOneLine() {
        XCTAssertEqual(docks([ask("a")], above: ["a"], folded: true).map(\.open), [false])
    }

    func testADockLeavesRowsBesideItAndAShortListPutsTheAnswersFirst() {
        XCTAssertEqual(AskDock.most(of: 600), 396, accuracy: 0.01)
        XCTAssertEqual(AskDock.most(of: 300), 228, accuracy: 0.01)
        XCTAssertEqual(AskDock.most(of: 430), 320, accuracy: 0.01)
    }
}
