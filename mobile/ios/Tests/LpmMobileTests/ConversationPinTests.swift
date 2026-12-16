import XCTest
@testable import LpmMobile

/// The desktop's conversation/chatPins.test.ts and the store's side of it.
@MainActor
final class ConversationPinTests: XCTestCase {
    private func item(_ id: String, _ kind: String, _ text: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": kind, "text": text])!
    }

    private func step(_ id: String) -> ConversationItem {
        ConversationItem(["id": id, "kind": "tool", "what": "run", "verb": "Ran", "subject": "ls", "state": "done"])!
    }

    private func pin(_ id: String) -> ConversationPin { ConversationPin(id: id, label: id) }

    /// A finished turn whose first words are folded with its work, then a short one.
    private var items: [ConversationItem] {
        [item("p1", "prompt", "One"), item("early", "text", "Looking"), step("s1"), item("a1", "text", "Done one"),
         item("p2", "prompt", "Two"), item("a2", "text", "Done two")]
    }

    private func place(_ ids: [String], more: Bool = false) -> [PlacedPin] {
        PlacedPin.place(ids.map(pin), in: ConversationRow.rows(items, live: false), more: more)
    }

    func testPlacesPinsInTheChatsOrderAndFindsTheOneFoldedWithItsTurnsWork() {
        let placed = place(["a2", "early", "p1"])
        XCTAssertEqual(placed.map(\.id), ["p1", "early", "a2"])
        XCTAssertEqual(placed.map(\.folded), [false, true, false])
        XCTAssertEqual(placed[1].row, "work:p1")
    }

    func testPutsPinsNotLoadedYetFirstAndDropsRewoundOnesOnceEverythingIs() {
        XCTAssertEqual(place(["far", "a1"], more: true).map(\.row), [nil, "a1"])
        XCTAssertEqual(place(["far", "a1"]).map(\.id), ["a1"])
    }

    func testDropsAPinRewoundAwayWhileOlderMessagesArentLoaded() {
        let at = { (id: String, seconds: Double) in
            ConversationPin(id: id, at: Date(timeIntervalSince1970: seconds), label: id)
        }
        let placed = PlacedPin.place([at("older", 1), at("rewound", 9), pin("a1")],
                                     in: ConversationRow.rows(items, live: false), more: true,
                                     since: Date(timeIntervalSince1970: 5))
        XCTAssertEqual(placed.map(\.id), ["older", "a1"])
    }

    func testShowsTheLastPinAboveTheTopOfTheScreen() {
        let rows = ConversationRow.rows(items, live: false)
        let placed = place(["p1", "a1", "a2"])
        let shown = { (top: String?, above: Set<String>) in
            PlacedPin.shown(placed, rows: rows, top: top, above: above)
        }
        XCTAssertEqual(shown("a2", []), 1)
        XCTAssertEqual(shown("a2", ["a2"]), 2)
        XCTAssertEqual(shown("a1", []), 0)
        // At the first one, the last comes round again.
        XCTAssertEqual(shown("p1", []), 2)
        XCTAssertEqual(shown(nil, []), 2)
        XCTAssertNil(PlacedPin.shown([], rows: rows, top: nil, above: []))
    }

    func testAPinNotLoadedYetIsAboveEverything() {
        let rows = ConversationRow.rows(items, live: false)
        XCTAssertEqual(PlacedPin.shown(place(["far", "a2"], more: true), rows: rows, top: "p1", above: []), 0)
    }

    func testReadsPinsAndKeepsThemWhileAFrameSaysNothing() {
        let store = ConversationStore()
        let frame: ([String: Any]) -> ConversationUpdate = { extra in
            ConversationUpdate(["id": "t", "ok": true, "reset": false, "items": [[String: Any]]()]
                .merging(extra) { $1 })
        }
        store.apply(frame(["reset": true]))
        XCTAssertNil(store.list("t").pins, "a Mac that can't keep pins sends none")
        store.apply(frame(["reset": true, "pins": [["id": "a", "at": 1000, "label": "Answer", "preview": "Words"]]]))
        XCTAssertEqual(store.list("t").pins, [ConversationPin(id: "a", at: Date(timeIntervalSince1970: 1),
                                                              label: "Answer", preview: "Words")])
        store.apply(frame([:]))
        XCTAssertEqual(store.list("t").pins?.count, 1)
        store.apply(frame(["pins": [[String: Any]]()]))
        XCTAssertEqual(store.list("t").pins, [])
    }

    func testAsksToPinAMessageAndToPageBackToIt() throws {
        let read: (String) throws -> [String: Any] = {
            try XCTUnwrap(JSONSerialization.jsonObject(with: Data($0.utf8)) as? [String: Any])
        }
        let pin = try read(Wire.conversationPin(id: "t", project: "app", item: "a", at: Date(timeIntervalSince1970: 2),
                                                text: "Done.", reqId: "r"))
        XCTAssertEqual(pin["t"] as? String, "conversationPin")
        XCTAssertEqual(pin["at"] as? Int, 2000)
        XCTAssertEqual(pin["text"] as? String, "Done.")
        let page = try read(Wire.conversationPage(id: "t", project: "app", before: "z", until: "a", reqId: "r"))
        XCTAssertEqual(page["until"] as? String, "a")
        XCTAssertNil(try read(Wire.conversationPage(id: "t", project: "app", before: "z", reqId: "r"))["until"])
    }

    func testPinsAReplyByAnyPieceOfItAndGivesAllOfItsWords() throws {
        let message = try XCTUnwrap(PinnableMessage(item("b", "text", "Done."), lead: [item("a", "text", "First.")]))
        XCTAssertEqual(message.text, "First.\n\nDone.")
        let pinning = ConversationPinning()
        pinning.pinned = ["a"]
        var asked: [String] = []
        pinning.toggle = { id, _, _ in asked.append(id) }
        message.toggle(pinning)
        pinning.pinned = []
        message.toggle(pinning)
        XCTAssertEqual(asked, ["a", "b"])
        XCTAssertNil(PinnableMessage(step("s")))
    }
}
