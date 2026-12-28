import XCTest
@testable import LpmMobile

/// Entries from before the list a watch sent, which the Mac keeps current once told of them.
@MainActor
final class ConversationKeptTests: XCTestCase {
    func testWhatWasScrolledBackToIsNamedByItsMarks() {
        var list = ConversationList()
        list.reset(frame([("b", "vb"), ("c", "vc")]))
        XCTAssertNil(list.kept)
        list.items = frame([("a", "va")]).items + list.items
        XCTAssertEqual(list.kept, ConversationKept(from: "a", before: "b", marks: ["va"]))
    }

    func testAWatchStartedOverIsToldAgainOfWhatStayed() {
        let store = ConversationStore()
        store.apply(frame([("a", "va"), ("b", "vb")]))
        XCTAssertEqual(store.list("t").start, "a")
        store.apply(frame([("b", "vb"), ("c", "vc")]))
        XCTAssertEqual(store.list("t").items.map(\.id), ["a", "b", "c"])
        // Said as the list came, so the Mac keeps it all current now.
        XCTAssertEqual(store.list("t").start, "a")
        XCTAssertNil(store.list("t").kept)
        store.apply(frame([("a", "va2")], reset: false))
        XCTAssertEqual(store.list("t").items.map(\.mark), ["va2", "vb", "vc"])
    }

    func testAMacThatMarksNoEntriesIsToldNothing() {
        var list = ConversationList()
        list.reset(frame([("a", nil), ("b", nil)]))
        list.reset(frame([("b", nil)]))
        XCTAssertEqual(list.items.count, 2)
        XCTAssertNil(list.kept)
    }

    func testTheRequestNamesTheTerminalAndItsAgent() throws {
        let kept = ConversationKept(from: "a", before: "c", marks: ["va", "vb"])
        let sent = Wire.conversationKept(id: "t", kept, agent: "call")
        let o = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(sent.utf8)) as? [String: Any])
        XCTAssertEqual(o as NSDictionary, ["t": "conversationKept", "id": "t", "agent": "call", "from": "a",
                                           "before": "c", "marks": ["va", "vb"]])
    }

    private func frame(_ entries: [(id: String, mark: String?)], reset: Bool = true) -> ConversationUpdate {
        let items = entries.map { entry in
            var o: [String: Any] = ["id": entry.id, "kind": "text", "text": entry.id]
            o["v"] = entry.mark
            return o
        }
        return ConversationUpdate(["id": "t", "ok": true, "reset": reset, "items": items])
    }
}
