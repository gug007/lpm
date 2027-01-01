import XCTest
@testable import LpmMobile

final class ConversationHeldTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_000)

    func testARetrySaysWhenTheRequestGoesOutAgain() {
        let held = ConversationHeld(["kind": "retry", "reason": "500 Internal server error", "secs": 9,
                                     "attempt": 5, "of": 10], now: now)
        XCTAssertEqual(held, .retry(reason: "500 Internal server error", next: now.addingTimeInterval(9),
                                    attempt: 5, of: 10))
        XCTAssertEqual(ConversationHeld.countdown(to: now.addingTimeInterval(9), now: now), "in 9s")
        XCTAssertEqual(ConversationHeld.countdown(to: now.addingTimeInterval(95), now: now), "in 1m 35s")
        XCTAssertEqual(ConversationHeld.countdown(to: now, now: now.addingTimeInterval(2)), "now")
    }

    func testALimitSaysWhenTheTurnGoesOn() {
        XCTAssertEqual(ConversationHeld(["kind": "limit", "when": "at 4am"]), .limit(when: "at 4am"))
        XCTAssertNil(ConversationHeld(["kind": "limit"]))
        XCTAssertNil(ConversationHeld(["kind": "other"]))
        XCTAssertNil(ConversationHeld(nil))
    }

    func testACompactionIsSaid() {
        XCTAssertEqual(ConversationHeld(["kind": "compact"]), .compact)
        XCTAssertEqual(WorkingActivity.compacting.verb, "Compacting")
        XCTAssertEqual(WorkingActivity.compacting.subject, "the conversation to free up context")
    }

    @MainActor
    func testAFrameThatDoesNotSayLetsGo() {
        let store = ConversationStore()
        let frame: ([String: Any]) -> ConversationUpdate = { extra in
            ConversationUpdate(["id": "t", "ok": true, "reset": false, "items": [[String: Any]]()]
                .merging(extra) { $1 })
        }
        store.apply(frame(["held": ["kind": "limit", "when": "at 4am"]]))
        XCTAssertEqual(store.list("t").held, .limit(when: "at 4am"))
        store.apply(ConversationUpdate(["id": "t", "ok": false, "error": "Couldn't read it"]))
        XCTAssertEqual(store.list("t").held, .limit(when: "at 4am"))
        store.apply(frame([:]))
        XCTAssertNil(store.list("t").held)
    }

    @MainActor
    func testALongPromptSentFromHereIsKnownByItsStart() throws {
        let item: ([String: Any]) throws -> ConversationItem = { extra in
            try XCTUnwrap(ConversationItem(["id": "a", "kind": "prompt"].merging(extra) { $1 }))
        }
        let long = try item(["text": "Count the log: 10:00 sav…", "cut": true])
        XCTAssertTrue(long.says("Count the log: 10:00 saved, 10:01 the end"))
        XCTAssertFalse(long.says("Count the shops"))
        XCTAssertFalse(try item(["text": "Count the log"]).says("Count the log lines"))
        XCTAssertTrue(try item(["text": "Count the log\n"]).says("Count the log"))
    }

    func testAnErrorSaysTheAgentWentOnByItself() {
        let item: ([String: Any]) -> ConversationItem = { extra in
            ConversationItem(["id": "n", "kind": "notice", "notice": "error", "text": "You've hit your 5-hour limit"]
                .merging(extra) { $1 })!
        }
        XCTAssertTrue(item(["resumed": true]).resumed)
        XCTAssertFalse(item([:]).resumed)
    }
}

final class UnansweredPromptTests: XCTestCase {
    private func item(_ o: [String: Any]) -> ConversationItem { ConversationItem(o)! }
    private var prompt: ConversationItem { item(["id": "p", "kind": "prompt", "text": "Fix it", "images": 2]) }

    func testTheNewestPromptIsOneUntilItsAnswerStarts() {
        let thought = item(["id": "t", "kind": "tool", "what": "think", "verb": "Thought", "state": "done"])
        let answer = item(["id": "a", "kind": "text", "text": "Sure"])
        let one = UnansweredPrompt(text: "Fix it", item: "p", images: 2)
        XCTAssertEqual(UnansweredPrompt.of(ConversationList(items: [prompt])), one)
        XCTAssertEqual(UnansweredPrompt.of(ConversationList(items: [prompt, thought])), one)
        XCTAssertNil(UnansweredPrompt.of(ConversationList(items: [prompt, answer])))
        XCTAssertNil(UnansweredPrompt.of(ConversationList()))
    }

    func testOneSentFromHereIsItBeforeTheTranscriptHasIt() {
        let sent: (Bool, Bool) -> ConversationList = { queued, failed in
            ConversationList(items: [self.item(["id": "a", "kind": "text", "text": "Done"])],
                             sending: [PendingPrompt(text: "Next", queued: queued, failed: failed)])
        }
        XCTAssertEqual(UnansweredPrompt.of(sent(false, false)), UnansweredPrompt(text: "Next"))
        // One the agent takes after this turn isn't what it works on, nor one it never got.
        XCTAssertNil(UnansweredPrompt.of(sent(true, false)))
        XCTAssertNil(UnansweredPrompt.of(sent(false, true)))
    }
}
