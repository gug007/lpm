import XCTest
@testable import LpmMobile

/// A reply under way shows once at the end of its conversation, whoever sent it,
/// until its answer is in the history.
final class AutomationReplyTests: XCTestCase {
    private let root = AutomationHistoryEntry(["at": 100, "result": "completed", "output": "Bumped", "session": "s"])
    private let answer = AutomationHistoryEntry(["at": 300, "result": "completed", "output": "Yes", "follows": 100,
                                                 "question": "Is it safe?"])

    private func thread(_ entries: [AutomationHistoryEntry]) -> AutomationThread { automationThreads(entries)[0] }

    private func here(_ run: [String: Any]?, running: Bool = true) -> AutomationRunHere {
        var fields: [String: Any] = ["id": "bump", "project": "web", "running": running]
        if let run { fields["liveRuns"] = [["project": "web", "since": 200].merging(run) { $1 }] }
        return AutomationJob(fields).runHere("web")
    }

    private func scene(_ entries: [AutomationHistoryEntry], _ here: AutomationRunHere,
                       reads: Int = 1) -> AutomationReplyScene {
        AutomationReplyScene(thread: thread(entries), here: here, historyReads: reads)
    }

    private var replying: AutomationRunHere { here(["follows": 100, "question": "Is it safe?"]) }
    private var idle: AutomationRunHere { here(nil, running: false) }

    func testAReplySentFromElsewhereOrBeforeReopeningShows() {
        var watch = AutomationReplyWatch()
        let now = scene([root], replying)
        watch.see(now)
        XCTAssertEqual(watch.reply(in: now), AutomationReply(text: "Is it safe?", follows: 100))
        XCTAssertEqual(replying.since, 200)
    }

    func testAReplySentHereShowsOnceAsTheMacTakesItOver() {
        var watch = AutomationReplyWatch()
        watch.send("Is it safe?", after: thread([root]))
        XCTAssertEqual(watch.reply(in: scene([root], idle))?.text, "Is it safe?")
        watch.see(scene([root], replying))
        XCTAssertEqual(watch.reply(in: scene([root], replying)), AutomationReply(text: "Is it safe?", follows: 100))
        // The answer is in the history while the row still says it runs.
        XCTAssertNil(watch.reply(in: scene([root, answer], replying, reads: 2)))
        watch.see(scene([root, answer], idle, reads: 2))
        XCTAssertNil(watch.reply(in: scene([root, answer], idle, reads: 2)))
    }

    func testAnEndedReplyStaysUntilItsAnswerIsRead() {
        var watch = AutomationReplyWatch()
        watch.see(scene([root], replying))
        watch.see(scene([root], idle))
        XCTAssertNotNil(watch.reply(in: scene([root], idle)))
        XCTAssertNil(watch.reply(in: scene([root, answer], idle, reads: 2)))
    }

    func testAStoppedReplyThatLeftNothingGoesAway() {
        var watch = AutomationReplyWatch()
        watch.send("Is it safe?", after: thread([root]))
        watch.see(scene([root], replying))
        watch.see(scene([root], idle))
        watch.see(scene([root], idle, reads: 2))
        XCTAssertNil(watch.reply(in: scene([root], idle, reads: 2)))
    }

    func testARefusedReplyGoesAway() {
        var watch = AutomationReplyWatch()
        watch.send("Is it safe?", after: thread([root]))
        watch.fail()
        XCTAssertNil(watch.reply(in: scene([root], idle)))
    }

    func testAnotherRunIsNotThisConversations() {
        var watch = AutomationReplyWatch()
        let newer = scene([root], here([:]))
        watch.see(newer)
        XCTAssertNil(newer.live)
        XCTAssertNil(watch.reply(in: newer))
        let other = here(["follows": 50, "question": "And that?"])
        XCTAssertNil(scene([root], other).live)
        XCTAssertNil(automationThread(answeredBy: other.run, in: [thread([root])]))
        XCTAssertEqual(automationOtherRunTitle(here([:]).run!), "A newer run is going.")
        XCTAssertEqual(automationOtherRunHint(here([:]).run!), "Reply when the newer run ends")
        XCTAssertEqual(automationOtherRunTitle(other.run!), "A reply to another run is going.")
        XCTAssertEqual(automationOtherRunHint(other.run!), "Reply when the other reply ends")
    }

    func testAnOlderMacKeepsWhatWasSentUntilTheNextMessage() {
        var watch = AutomationReplyWatch()
        let plain = AutomationHistoryEntry(["at": 300, "result": "completed", "output": "Yes", "resumed": "s"])
        watch.send("Is it safe?", after: thread([root]))
        watch.see(scene([root], here(nil)))
        XCTAssertEqual(watch.reply(in: scene([root], here(nil)))?.text, "Is it safe?")
        watch.see(scene([root], idle))
        XCTAssertNotNil(watch.reply(in: scene([root], idle)))
        XCTAssertNil(watch.reply(in: scene([root, plain], idle, reads: 2)))
    }

    func testAnOlderMacsRunNamesNoReply() {
        var watch = AutomationReplyWatch()
        let now = scene([root], here(nil))
        watch.see(now)
        XCTAssertNil(now.live)
        XCTAssertNil(watch.reply(in: now))
    }
}
