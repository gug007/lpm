import XCTest
@testable import LpmMobile

@MainActor
final class CatchUpTests: XCTestCase {
    private func item(_ terminal: String, at: Int = 5_000, state: AgentState = .done,
                      text: String? = "All 23 tests pass.") -> CatchUpItem {
        let row = ProjectAgentRow(id: "claude_code_\(terminal)", state: state, title: "Fix CI", provider: "Claude Code",
                                  terminalId: terminal, since: 1_000, until: at,
                                  keys: ["claude_code_\(terminal)"], seenAt: nil)
        return CatchUpItem(reply: AgentReply(project: "storefront", row: row, text: text), ts: at)
    }

    func testOpeningSaysWhoseReplyItIs() {
        XCTAssertEqual(item("a").opening(saysEnd: false), "Fix CI, in storefront.")
        XCTAssertEqual(item("a", text: nil).opening(saysEnd: true), "Fix CI, in storefront, finished.")
        XCTAssertEqual(item("a", state: .error).opening(saysEnd: false), "Fix CI, in storefront, stopped with a problem.")
    }

    func testDetailSaysHowTheTurnEnded() {
        let now = Date(timeIntervalSince1970: 5 + 8 * 60)
        XCTAssertEqual(item("a").detail(now: now), "storefront · Claude Code · finished 8m ago")
        XCTAssertEqual(item("a", state: .error).detail(now: now), "storefront · Claude Code · stopped with a problem 8m ago")
    }

    func testTheQueueTakesInNewRepliesAfterTheWaitingOnes() {
        let queue = [item("a"), item("b"), item("c")]
        let unread = [item("d", at: 9_000), item("c"), item("a")]
        let next = CatchUpStore.queue(queue, at: 0, unread: unread)
        XCTAssertEqual(next.map(\.reply.terminal), ["a", "c", "d"])
    }

    func testAnAgentThatFinishedAgainIsReadAgain() {
        let next = CatchUpStore.queue([item("a"), item("b")], at: 1, unread: [item("a", at: 9_000)])
        XCTAssertEqual(next.map(\.ts), [5_000, 5_000, 9_000])
    }

    func testAWaitingReplyTakesTheTextThatArrived() {
        let next = CatchUpStore.queue([item("a"), item("b", text: nil)], at: 0, unread: [item("b")])
        XCTAssertEqual(next.last?.reply.text, "All 23 tests pass.")
    }

    func testTheAnswerNamesTheFinish() {
        let answer = AgentAnswer(to: item("a"), server: "mac", text: "Ship it")
        XCTAssertEqual(answer.action, .reply)
        XCTAssertEqual(answer.ts, 5_000)
        XCTAssertEqual(answer.key, "claude_code_a")
        XCTAssertEqual(answer.terminalId, "a")
        XCTAssertEqual(answer.text, "Ship it")
    }

    func testATakeEndsWhenTheWordsStop() {
        let start = Date(timeIntervalSince1970: 0)
        let take = CatchUpTake(at: start)
        XCTAssertFalse(take.isOver(words: "", level: 0, at: start + 7))
        XCTAssertFalse(take.isOver(words: "Ship", level: 0.9, at: start + 7.5))
        XCTAssertFalse(take.isOver(words: "Ship it", level: 0.9, at: start + 9))
        XCTAssertFalse(take.isOver(words: "Ship it", level: 0.9, at: start + 11))
        XCTAssertTrue(take.isOver(words: "Ship it", level: 0.9, at: start + 11.6), "noise isn't words")
    }

    func testATakeWithoutLiveWordsEndsWhenItGoesQuiet() {
        let start = Date(timeIntervalSince1970: 0)
        let take = CatchUpTake(at: start)
        XCTAssertFalse(take.isOver(words: "", level: 0.6, at: start + 3))
        XCTAssertFalse(take.isOver(words: "", level: 0.1, at: start + 5))
        XCTAssertTrue(take.isOver(words: "", level: 0.1, at: start + 5.6))
    }

    func testATakeNobodySpeaksInEnds() {
        let start = Date(timeIntervalSince1970: 0)
        let take = CatchUpTake(at: start)
        XCTAssertTrue(take.isOver(words: "", level: 0.1, at: start + 8.1))
    }
}
