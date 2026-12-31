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

    func testWhatCameBeforeAPromptIsKnownByTheNewestEntryThenOrItsTime() throws {
        let sending = [sent("continue"), sent("next")]
        let known = [try item(text("a")), try item(["id": "c", "kind": "notice", "text": "Compacted", "notice": "compacted"])]
        let old = ConversationList(sending: sending).predatesSent(after: ConversationGap(ConversationList(items: known)))
        XCTAssertTrue(old(known[0]))
        XCTAssertFalse(old(known[1]))
        XCTAssertFalse(old(try item(prompt("b", "continue"))))
        XCTAssertFalse(old(try item(at(text("d"), .now))))
        XCTAssertFalse(old(try item(at(text("d"), .now.addingTimeInterval(-30)))))
        XCTAssertTrue(old(try item(at(text("d"), .now.addingTimeInterval(-90)))))
    }

    func testAPromptWaitsForWhatCameInBeforeAWholeList() throws {
        var list = try away([sent("continue"), sent("lost")])
        XCTAssertEqual(list.sending.map(\.text), ["continue", "lost"])
        // One that couldn't be read is still to be read with the next whole list.
        list.reset(try frame([text("y"), text("z")], more: true))
        XCTAssertNotNil(list.gap)
        let earlier = [prompt("p", "lost"), text("a"), prompt("b", "continue"), text("x")]
        XCTAssertTrue(list.settle(reading: try earlier.map(item), before: "y"))
        XCTAssertNil(list.gap)
        XCTAssertEqual(list.sending.map(\.text), ["lost"])
        XCTAssertEqual(list.items.map(\.id), ["y", "z"])
    }

    func testAPromptInOtherWordsIsKnownOnceWhatCameBeforeItIsRead() throws {
        var list = try away([sent("continue")], [prompt("y", "continue, reworded"), text("z")])
        XCTAssertEqual(list.sending.map(\.text), ["continue"])
        XCTAssertTrue(list.settle(reading: [try item(text("a")), try item(text("x"))], before: "y"))
        XCTAssertEqual(list.sending, [])
    }

    func testAPromptTheListHasDoesntShowAsOnItsWay() throws {
        let list = try away([sent("continue"), sent("next")], [prompt("y", "continue"), text("z")])
        XCTAssertNotNil(list.gap)
        XCTAssertEqual(list.stillSending.map(\.text), ["next"])
    }

    func testAPromptTakesNoEntryFromBeforeItWasSent() throws {
        var list = try away([sent("continue")])
        var later = sent("and the prices")
        later.after = "z"
        list.sending.append(later)
        let earlier = [text("a"), prompt("b", "continue"), prompt("c", "typed in the terminal")]
        XCTAssertTrue(list.settle(reading: try earlier.map(item), before: "z"))
        XCTAssertEqual(list.sending, [later])
        list.apply([try item(prompt("d", "and the prices"))])
        XCTAssertEqual(list.sending, [])
    }

    func testNothingIsLeftToReadOnceThePromptIsDismissed() throws {
        var list = try away([sent("continue")])
        list.sending.removeAll()
        list.settle(after: try XCTUnwrap(list.gap))
        XCTAssertNil(list.gap)
    }

    /// A chat back on screen, whose whole list no longer goes back to where `sending` was sent.
    private func away(_ sending: [PendingPrompt], _ items: [[String: Any]]? = nil) throws -> ConversationList {
        var list = ConversationList(items: [try item(text("a"))], loaded: true, sending: sending)
        list.reset(try frame(items ?? [text("z")], more: true))
        return list
    }

    private func sent(_ text: String) -> PendingPrompt { PendingPrompt(text: text, queued: false) }
    private func prompt(_ id: String, _ text: String) -> [String: Any] { ["id": id, "kind": "prompt", "text": text] }
    private func text(_ id: String, _ text: String = "words") -> [String: Any] { ["id": id, "kind": "text", "text": text] }
    private func at(_ o: [String: Any], _ date: Date) -> [String: Any] {
        o.merging(["at": date.timeIntervalSince1970 * 1000]) { $1 }
    }
    private func item(_ o: [String: Any]) throws -> ConversationItem { try XCTUnwrap(ConversationItem(o)) }
    private func frame(_ items: [[String: Any]], more: Bool = false) throws -> ConversationUpdate {
        ConversationUpdate(["id": "t", "ok": true, "reset": true, "more": more, "items": items])
    }
}
