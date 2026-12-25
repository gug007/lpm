import XCTest
@testable import LpmMobile

@MainActor
final class NoteUndoTests: XCTestCase {
    private func note(_ id: String, chat: String = "c") -> NoteMessage {
        NoteMessage(["id": id, "chatId": chat, "ts": 1, "text": "note \(id)"])
    }

    /// A store with a chat's notes loaded, newest first as the Mac sends them.
    private func store(_ ids: String...) -> NotesStore {
        let store = NotesStore()
        store.messages[store.key("web", "c")] = ids.reversed().map { note($0) }
        return store
    }

    private func shown(_ store: NotesStore) -> [String] {
        store.orderedMessages("web", chatId: "c").map(\.id)
    }

    func testADeletedNoteIsBackInItsPlaceOnUndo() {
        let store = store("a", "b", "c")
        store.remove("web", note("b"))
        XCTAssertEqual(shown(store), ["a", "c"])
        XCTAssertEqual(store.deletingMessage, "Note deleted")
        store.messages[store.key("web", "c")] = ["d", "c", "b", "a"].map { note($0) }
        XCTAssertEqual(shown(store), ["a", "c", "d"], "the Mac hasn't heard yet")
        store.undoDelete()
        XCTAssertEqual(shown(store), ["a", "b", "c", "d"])
        XCTAssertNil(store.deletingMessage)
        XCTAssertTrue(store.deletesSent.isEmpty)
    }

    func testDeletesInARowShareOneUndoAndGoTogether() {
        let store = store("a", "b", "c")
        store.remove("web", note("a"))
        store.remove("web", note("b"))
        store.remove("web", note("b"))
        XCTAssertEqual(store.deletingMessage, "2 notes deleted")
        store.finishDeleting()
        XCTAssertNil(store.deletingMessage)
        XCTAssertEqual(Set(store.deletesSent.values.map(\.id)), ["a", "b"])
        XCTAssertEqual(shown(store), ["c"], "still out of sight until the Mac answers")
        store.finishDeleteNote("web", id: "a", error: nil)
        store.finishDeleteNote("web", id: "b", error: "sql: no rows in result set")
        XCTAssertEqual(store.messages[store.key("web", "c")]?.map(\.id), ["c"])
        XCTAssertTrue(store.noteError.isEmpty, "gone already is gone")
    }

    func testAFailedDeleteBringsTheNoteBackAndSaysWhy() {
        let store = store("a", "b")
        store.chatDidOpen("web", chatId: "c")
        store.remove("web", note("a"))
        store.finishDeleting()
        store.finishDeleteNote("web", id: "a", error: "disk full")
        XCTAssertEqual(shown(store), ["a", "b"])
        XCTAssertEqual(store.noteError[store.key("web", "a")], "disk full")
        XCTAssertNil(store.chatError["web"])
    }

    func testAFailureAfterLeavingTheChatIsSaidOnTheList() {
        let store = store("a")
        store.remove("web", note("a"))
        store.finishDeleting()
        store.finishDeleteNote("web", id: "a", error: "disk full")
        XCTAssertEqual(store.chatError["web"], "disk full")
    }

    func testLeavingTheAppOrTheMacSendsItAtOnce() {
        let away = AppModel(), left = AppModel()
        for model in [away, left] {
            model.notes.messages[model.notes.key("web", "c")] = [note("a")]
            model.notes.remove("web", note("a"))
        }
        away.setInForeground(false)
        XCTAssertEqual(away.notes.deletesSent.values.map(\.id), ["a"])
        let notes = left.notes
        left.resetSessionState()
        XCTAssertEqual(notes.deletesSent.values.map(\.id), ["a"])
    }

    func testADroppedConnectionAsksAgain() {
        let store = store("a")
        store.remove("web", note("a"))
        store.finishDeleting()
        store.handleConnectionReset()
        XCTAssertEqual(store.deletesSent.values.map(\.id), ["a"])
        XCTAssertEqual(shown(store), [])
    }

    func testDeletingAChatSendsItsNotesFirst() {
        let store = store("a")
        store.remove("web", note("a"))
        store.deleteChat("web", chatId: "c")
        XCTAssertNil(store.deletingMessage)
        XCTAssertEqual(store.deletesSent.values.map(\.id), ["a"])
    }
}
