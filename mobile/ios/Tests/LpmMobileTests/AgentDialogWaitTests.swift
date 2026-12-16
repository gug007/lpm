import XCTest
@testable import LpmMobile

/// A waiting card's screen read again while the app is on screen, once per tab however
/// many of its cards show, and at once when the app comes back. Android's AgentDialogWaitTest.
@MainActor
final class AgentDialogWaitTests: XCTestCase {
    private var asks: [String] = []
    private var shown = true

    private func wait() -> AgentDialogWait {
        let wait = AgentDialogWait(timers: GenerationTimeout<String>(), read: 0.05, look: .milliseconds(100))
        wait.ask = { [unowned self] _, terminal in asks.append(terminal) }
        wait.onScreen = { [unowned self] in shown }
        return wait
    }

    private func settle(_ ms: Int) async {
        try? await Task.sleep(for: .milliseconds(ms))
    }

    func testTwoCardsOfOneTabReadItOnceAndOnlyOneReadsFirst() async {
        let wait = wait()
        var quick = 0
        let first = Task { await wait.follow(project: "api", terminal: "t", key: "k") { quick += 1 } }
        let second = Task { await wait.follow(project: "api", terminal: "t", key: "k") { quick += 1 } }
        await settle(530)
        XCTAssertEqual(quick, 1)
        XCTAssert((4...6).contains(asks.count), "\(asks.count)")

        first.cancel()
        await settle(20)
        let before = asks.count
        await settle(320)
        XCTAssert((2...4).contains(asks.count - before), "the other card takes over: \(asks.count - before)")
        second.cancel()
    }

    func testNothingIsReadWhileTheAppIsAwayAndItIsReadAtOnceOnReturn() async {
        let wait = wait()
        let card = Task { await wait.follow(project: "api", terminal: "t", key: "k") {} }
        await settle(150)
        shown = false
        await settle(120)
        let before = asks.count
        wait.drew("t")
        await settle(500)
        XCTAssertEqual(asks.count, before)

        shown = true
        wait.cameBack()
        await settle(20)
        XCTAssertEqual(asks.count, before + 1)
        card.cancel()
    }

    func testTheFirstReadsWaitForTheAppToComeBack() async {
        let wait = wait()
        shown = false
        var tries = 0
        let card = Task {
            await wait.follow(project: "api", terminal: "t", key: "k") {
                await wait.shown()
                tries += 1
            }
        }
        await settle(150)
        XCTAssertEqual(tries, 0)
        shown = true
        wait.cameBack()
        await settle(20)
        XCTAssertEqual(tries, 1)
        card.cancel()
    }

    func testACardLeavingWhileTheAppIsAwayStopsWaiting() async {
        let wait = wait()
        shown = false
        let card = Task { await wait.follow(project: "api", terminal: "t", key: "k") {} }
        await settle(50)
        card.cancel()
        await card.value
        XCTAssert(asks.isEmpty)
    }
}
