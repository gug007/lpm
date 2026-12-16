import SwiftUI
import XCTest
@testable import LpmMobile

/// The desktop's conversation/viewRows.test.ts.
final class ConversationDrawnRowTests: XCTestCase {
    private func prompt(_ id: String) -> ConversationItem { ConversationItem(["id": id, "kind": "prompt", "text": id])! }
    private func text(_ id: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "text", "text": id])!
    }
    private func tool(_ id: String, _ what: String, _ extra: [String: Any] = [:]) -> ConversationItem {
        ConversationItem(["id": id, "kind": "tool", "what": what, "verb": "Did", "state": "done"]
            .merging(extra) { $1 })!
    }

    private var turn: [ConversationItem] {
        [prompt("p1"), tool("r1", "read"), tool("r2", "read"), text("m1"), tool("e1", "edit", ["path": "a.ts"]),
         tool("x1", "run"), text("a1")]
    }
    private var rows: [ConversationRow] {
        ConversationRow.rows(turn + [prompt("p2"), tool("x2", "run"), text("a2")])
    }
    private func drawn(_ mode: ConversationViewMode, opened: Set<String> = [], shut: Set<String> = []) -> [ConversationDrawnRow] {
        ConversationRow.drawn(rows, as: mode, opened: opened, shut: shut)
    }

    func testDrawsTodaysRowsInTheNormalView() {
        XCTAssertEqual(drawn(.normal), rows.map { ConversationDrawnRow(row: $0) })
    }

    func testLeavesThePromptsAndTheAnswersInTheFocusView() {
        XCTAssertEqual(drawn(.focus).map(\.id), ["p1", "a1", "p2", "a2"])
        XCTAssertEqual(drawn(.focus, opened: ["work:p1"]).map(\.id), ["p1", "work:p1", "a1", "p2", "a2"])
    }

    func testLeavesHowLongATurnTookToItsReplyInTheFocusView() {
        let items = [["id": "p", "kind": "prompt"] as [String: Any], ["id": "r", "kind": "tool", "what": "read", "state": "done"],
                     ["id": "x", "kind": "tool", "what": "run", "state": "done"], ["id": "a", "kind": "text"]]
            .enumerated().map { i, item in
                ConversationItem(item.merging(["text": "Said", "verb": "Did", "at": Double(i) * 1000] as [String: Any]) { $1 })!
            }
        let rows = ConversationRow.rows(items)
        func workLine(_ mode: ConversationViewMode) -> Bool? {
            ConversationRow.drawn(rows, as: mode).lazy.compactMap { drawn -> Bool? in
                if case .reply(_, _, let meta) = drawn.row { return meta?.workLine }
                return nil
            }.first
        }
        XCTAssertEqual(workLine(.normal), true)
        XCTAssertEqual(workLine(.focus), false)
    }

    func testDrawsEachStepAsARowOfItsOwnUnderItsTurnsLineInTheDetailedView() {
        let shown = drawn(.detailed)
        XCTAssertEqual(shown.map(\.id), ["p1", "work:p1", "steps:r1", "steps:r2", "m1", "steps:e1", "steps:x1", "a1",
                                         "p2", "steps:x2", "a2"])
        XCTAssertEqual(shown.filter(\.inWork).count, 5)
        XCTAssertEqual(shown.compactMap(\.joins), [
            ConversationStepJoins(above: false, below: true), ConversationStepJoins(above: true, below: false),
            ConversationStepJoins(above: false, below: true), ConversationStepJoins(above: true, below: false),
            ConversationStepJoins(),
        ])
        XCTAssertEqual(shown.holder(of: "e1")?.id, "steps:e1")
    }

    func testKeepsWorkTheReaderShutOnOneLineInTheDetailedView() {
        XCTAssertEqual(drawn(.detailed, shut: ["work:p1"]).prefix(3).map(\.id), ["p1", "work:p1", "a1"])
    }

    func testOpensTheStepsTheAgentHasWrittenPastInTheTurnItsOn() {
        let live = ConversationRow.rows([prompt("p"), tool("e1", "edit"), tool("e2", "edit"), text("t"), tool("x", "run")],
                                        live: true)
        XCTAssertEqual(ConversationRow.drawn(live, as: .detailed).map(\.id), ["p", "steps:e1", "steps:e2", "t", "steps:x"])
    }

    func testFindsWhereTheReaderIsOnceTheViewChanges() {
        let normal = drawn(.normal), focus = drawn(.focus), detailed = drawn(.detailed)
        XCTAssertEqual(focus.standIn(for: "p2", was: normal, of: rows), "p2")
        XCTAssertEqual(detailed.standIn(for: "work:p1", was: normal, of: rows), "work:p1")
        XCTAssertEqual(normal.standIn(for: "steps:x1", was: detailed, of: rows), "work:p1")
        XCTAssertEqual(focus.standIn(for: "steps:x1", was: detailed, of: rows), "a1")
        XCTAssertEqual(focus.standIn(for: "work:p1", was: normal, of: rows), "a1")
        XCTAssertEqual(focus.row(at: "x2", of: rows), "a2")
        XCTAssertNil(focus.row(at: "gone", of: rows))
    }

    func testPlacesAPinInItsOwnRowInTheDetailedViewAndInItsTurnsWorkElsewhere() {
        func placed(_ mode: ConversationViewMode, shut: Set<String> = []) -> PlacedPin? {
            let pin = ConversationPin(["id": "m1", "label": "m1"])!
            return PlacedPin.place([pin], in: drawn(mode, shut: shut).pinnable(rows, as: mode), more: false).first
        }
        XCTAssertEqual(placed(.detailed)?.row, "m1")
        XCTAssertEqual(placed(.detailed)?.folded, false)
        for other in [placed(.normal), placed(.focus), placed(.detailed, shut: ["work:p1"])] {
            XCTAssertEqual(other?.row, "work:p1")
            XCTAssertEqual(other?.folded, true)
        }
    }

    func testFindsTheReplyAPromptQuotesAndTheWorkToOpenForIt() {
        let place = { (id: String, drawn: [ConversationDrawnRow]) in drawn.place(of: id, in: self.rows) }
        for shown in [drawn(.normal), drawn(.focus), drawn(.detailed, shut: ["work:p1"])] {
            XCTAssertEqual(place("m1", shown)?.row, "work:p1")
            XCTAssertEqual(place("m1", shown)?.folded, true)
            XCTAssertEqual(place("a1", shown)?.row, "a1")
            XCTAssertEqual(place("a1", shown)?.folded, false)
        }
        XCTAssertEqual(place("m1", drawn(.detailed))?.row, "m1")
        XCTAssertEqual(place("m1", drawn(.detailed))?.folded, false)
        XCTAssertNil(place("gone", drawn(.normal)))
    }

    @MainActor
    func testTheScreensRowsFollowTheView() {
        let cache = ConversationShownCache()
        let items = turn + [prompt("p2"), tool("x2", "run")]
        let normal = cache.shown(items, live: false, firstNew: "x2")
        XCTAssertEqual(normal.viewed, normal.rows)
        XCTAssertEqual(normal.newRow, "steps:x2")
        XCTAssertEqual(normal.entries.count, items.count)
        let focus = cache.shown(items, live: false, firstNew: "x2", as: .focus)
        XCTAssertEqual(focus.rows, normal.rows)
        XCTAssertEqual(focus.pinnable, normal.rows)
        XCTAssertEqual(focus.entries, ["p1", "m1", "a1", "p2"])
        XCTAssertEqual(focus.newest, "p2")
        let opened = cache.shown(items, live: false, firstNew: "x2", as: .focus, opened: ["work:p1"])
        XCTAssertEqual(opened.viewed.map(\.id), ["p1", "work:p1", "a1", "p2"])
    }

    // MARK: The view kept on the phone

    private let suite = "ConversationDrawnRowTests"

    override func tearDown() {
        UserDefaults().removePersistentDomain(forName: suite)
        super.tearDown()
    }

    func testIsNormalUnlessAnotherWasPicked() {
        let defaults = UserDefaults(suiteName: suite)!
        func stored(_ raw: String?) -> ConversationViewMode {
            defaults.removePersistentDomain(forName: suite)
            if let raw { defaults.set(raw, forKey: ConversationViewMode.storageKey) }
            return AppStorage(wrappedValue: ConversationViewMode.standard, ConversationViewMode.storageKey,
                              store: defaults).wrappedValue
        }
        XCTAssertEqual(stored(nil), .normal)
        XCTAssertEqual(stored("everything"), .normal)
        XCTAssertEqual(stored("focus"), .focus)
        XCTAssertEqual(stored("detailed"), .detailed)
        XCTAssertEqual(ConversationViewMode.allCases.map(\.rawValue), ["focus", "normal", "detailed"])
    }
}
