import XCTest
@testable import LpmMobile

/// Which prompts sent from the phone its chat takes for the ones the agent wrote down.
final class ConversationSettleTests: XCTestCase {
    private let photo = "/tmp/lpm-upload-ab/IMG_1.jpg"

    func testAPictureIsNotPartOfWhatAPromptSays() {
        XCTAssertEqual(sentWords("look at this \(photo)"), "look at this")
        XCTAssertEqual(sentWords("'/tmp/lpm-upload-ab/My Shot.PNG' and\n\"C:\\\\Temp\\\\a b.png\""), "and")
        XCTAssertEqual(sentWords("\(photo) \(photo)"), "")
        XCTAssertEqual(sentWords("rename logo.png in /tmp/notes.pdf"), "rename logo.png in /tmp/notes.pdf")
        XCTAssertEqual(sentWords("!npm  test"), sentWords("! npm test"))
    }

    func testAPromptWithAPictureLeavesOnceAWholeListBringsIt() throws {
        var list = ConversationList(loaded: true, sending: [sent("look at this \(photo)")])
        list.reset(try frame([prompt("a", "look at this"), text("b", "I see a cat.")]))
        XCTAssertEqual(list.sending, [])

        list.sending = [sent("and this one? \(photo)"), sent("later")]
        list.reset(try frame([prompt("a", "look at this"), text("b"), prompt("c", "and this one?")]))
        XCTAssertEqual(list.sending.map(\.text), ["later"])
    }

    func testAPromptInOtherWordsTakesTheOldestOnlyPastWhatWasKnown() throws {
        var new = ConversationList(loaded: true, sending: [sent("start")])
        new.reset(try frame([prompt("a", "start, reworded")]))
        XCTAssertEqual(new.sending, [])

        var known = ConversationList(items: [try item(text("a"))], loaded: true, sending: [sent("next")])
        known.reset(try frame([text("a"), prompt("b", "next, reworded")]))
        XCTAssertEqual(known.sending, [])

        // Nothing says these came after it.
        var unread = ConversationList(sending: [sent("start")])
        unread.reset(try frame([prompt("old", "earlier")]))
        XCTAssertEqual(unread.sending.map(\.text), ["start"])
        var gone = ConversationList(items: [try item(text("a"))], loaded: true, sending: [sent("next")])
        gone.reset(try frame([prompt("x", "other")]))
        XCTAssertEqual(gone.sending.map(\.text), ["next"])
    }

    func testAShellCommandLeavesHoweverItsMarkIsSpaced() throws {
        var list = ConversationList(items: [try item(text("a"))], sending: [sent("!sleep 5 && echo hi")])
        list.reset(try frame([prompt("b", "! sleep 5 && echo hi")]))
        XCTAssertEqual(list.sending, [])
    }

    func testAFailedPromptStaysUntilItsOwnWordsLand() throws {
        var failed = sent("please keep this")
        failed.failed = true
        var list = ConversationList(sending: [failed])
        list.apply([try item(prompt("a", "hello"))])
        XCTAssertEqual(list.sending.map(\.text), ["please keep this"])

        list.sending.append(sent("next"))
        list.apply([try item(prompt("b", "please keep this"))])
        XCTAssertEqual(list.sending.map(\.text), ["next"])

        list.sending = [failed, sent("please keep this")]
        list.apply([try item(prompt("c", "please keep this"))])
        XCTAssertEqual(list.sending, [failed])
    }

    private func sent(_ text: String) -> PendingPrompt { PendingPrompt(text: text, queued: false) }
    private func prompt(_ id: String, _ text: String) -> [String: Any] { ["id": id, "kind": "prompt", "text": text] }
    private func text(_ id: String, _ text: String = "words") -> [String: Any] { ["id": id, "kind": "text", "text": text] }
    private func item(_ o: [String: Any]) throws -> ConversationItem { try XCTUnwrap(ConversationItem(o)) }
    private func frame(_ items: [[String: Any]]) throws -> ConversationUpdate {
        ConversationUpdate(["id": "t", "ok": true, "reset": true, "items": items])
    }
}
