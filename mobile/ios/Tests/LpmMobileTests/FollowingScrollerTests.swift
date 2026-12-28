import XCTest
@testable import LpmMobile

/// What the reader opens stays where they tapped it once it's too tall to fit, and nothing
/// else stops the list following new output.
@MainActor
final class FollowingScrollerTests: XCTestCase {
    private let start = Date(timeIntervalSince1970: 1_000)
    private let room: CGFloat = 700
    private let scroller = Scroller()

    /// Content `height` tall, scrolled to the end of what was `before` tall.
    private func content(_ height: CGFloat, before: CGFloat) -> CGRect {
        CGRect(x: 0, y: min(0, room - before), width: 390, height: height)
    }

    private func at(_ seconds: TimeInterval) -> Date { start.addingTimeInterval(seconds) }

    private func leaves(_ height: CGFloat, before: CGFloat, above: CGFloat = 0, _ seconds: TimeInterval = 0) -> Bool {
        scroller.leaves(content(height, before: before), room: room, above: above, now: at(seconds))
    }

    /// Taps `y` down the screen, at the end of content `height` tall, on what `opens`.
    private func tap(_ y: CGFloat, in height: CGFloat = 2_000, opens: Bool = true, _ seconds: TimeInterval = 0) {
        scroller.touched(y - content(height, before: height).minY)
        scroller.lifted(now: at(seconds))
        scroller.toggled(opens: opens, now: at(seconds))
    }

    // MARK: What they opened

    func testWhatOpensToMoreThanFitsStays() {
        XCTAssertFalse(leaves(5_000, before: 2_000), "nothing opened")
        tap(300)
        XCTAssertTrue(leaves(2_400, before: 2_000))
    }

    func testWhatFitsKeepsTheEndInView() {
        tap(300)
        XCTAssertFalse(leaves(2_200, before: 2_000))
        XCTAssertTrue(leaves(2_350, before: 2_200, 0.1), "its rows went on to learn their heights")
    }

    func testAChatThatFitsTheScreenHasNowhereToGo() {
        tap(20, in: 300)
        XCTAssertFalse(leaves(650, before: 300, above: 40))
        XCTAssertTrue(leaves(900, before: 300, above: 40))
    }

    func testAlreadyOffTheTopItDoesNotHold() {
        tap(100)
        XCTAssertFalse(leaves(2_900, before: 2_300))
    }

    func testAScrollThatTakesItNoHigherIsNotHeld() {
        tap(20)
        XCTAssertFalse(leaves(1_900, before: 2_000, above: 40))
        XCTAssertFalse(leaves(2_000, before: 2_000, above: 40))
    }

    // MARK: Shut again, the reader is at the end

    func testShutAgainTheEndIsBack() {
        let end = content(2_000, before: 2_000)
        let open = content(2_900, before: 2_000)
        XCTAssertFalse(Scroller.nearEnd(open, room: room))
        XCTAssertTrue(Scroller.endReturns(end, from: open, room: room))
        XCTAssertTrue(Scroller.endReturns(content(300, before: 300), from: content(900, before: 300), room: room),
                      "in a chat that fits the screen")
    }

    func testTheEndIsBackOnlyWhenItShowsAgain() {
        let open = content(2_900, before: 2_000)
        XCTAssertFalse(Scroller.endReturns(content(2_200, before: 2_000), from: open, room: room), "still below")
        XCTAssertFalse(Scroller.endReturns(open, from: content(2_000, before: 2_000), room: room), "it grew")
        var turned = content(2_000, before: 2_000)
        turned.size.width = 800
        XCTAssertFalse(Scroller.endReturns(turned, from: open, room: room), "the phone was turned")
    }

    // MARK: Output that lands before what they opened is read

    func testOutputLandingMeanwhileMovesWhatTheyOpened() {
        tap(300)
        XCTAssertFalse(leaves(2_030, before: 2_000), "opens to a spinner")
        scroller.landed()
        XCTAssertFalse(leaves(2_230, before: 2_030, 0.5), "output is followed")
        scroller.filled(now: at(1))
        XCTAssertTrue(leaves(2_480, before: 2_230, 1), "it's 70 down by then, not 300")
    }

    func testWhatIsReadRightAfterOutputLandsStays() {
        tap(300)
        scroller.landed()
        scroller.filled(now: at(0.05))
        XCTAssertTrue(leaves(2_400, before: 2_000, 0.05))
    }

    func testWhatTakesLongToReadStays() {
        tap(300)
        XCTAssertFalse(leaves(2_030, before: 2_000))
        scroller.filled(now: at(20))
        XCTAssertTrue(leaves(2_400, before: 2_030, 20))
    }

    func testEarlierEntriesTakeWhatTheyOpenedFurtherDown() {
        tap(300)
        XCTAssertFalse(leaves(2_030, before: 2_000), "opens to a spinner")
        scroller.landed()
        scroller.pushed(by: 1_800)
        XCTAssertFalse(leaves(3_830, before: 2_030, 0.2), "the end is still followed")
        scroller.filled(now: at(1))
        XCTAssertTrue(leaves(4_200, before: 3_830, 1))
    }

    // MARK: Nothing else stops the list following

    func testAskingForTheEndLetsGoOfWhatIsStillToBeRead() {
        tap(300)
        XCTAssertFalse(leaves(2_030, before: 2_000), "opens to a spinner")
        scroller.letGo()
        scroller.filled(now: at(1))
        XCTAssertFalse(leaves(2_900, before: 2_030, 1))
    }

    func testWhatGrowsIsWhatTheyOpenedOnlyForAWhile() {
        XCTAssertFalse(scroller.opens(now: start))
        tap(300)
        XCTAssertTrue(scroller.opens(now: at(0.1)))
        XCTAssertFalse(scroller.opens(now: at(3)))
        tap(300, opens: false, 4)
        XCTAssertFalse(scroller.opens(now: at(4)))
    }

    func testATapThatOpensNothingHoldsNothing() {
        scroller.touched(1_400)
        scroller.lifted(now: start)
        XCTAssertFalse(leaves(2_900, before: 2_000))
        scroller.filled(now: start)
        XCTAssertFalse(leaves(2_900, before: 2_000), "nor does what's read without a tap")
    }

    func testShuttingHoldsNothing() {
        tap(100)
        tap(100, opens: false, 0.2)
        XCTAssertFalse(leaves(2_150, before: 2_000, 0.3))
    }

    func testLaterOutputIsNotWhatTheyOpened() {
        tap(100)
        XCTAssertFalse(leaves(2_050, before: 2_000))
        XCTAssertFalse(leaves(2_200, before: 2_050, 1), "an edit's diff, read after the edit landed")
    }

    func testOutputRightAfterOpeningIsFollowed() {
        tap(100)
        XCTAssertFalse(leaves(2_050, before: 2_000))
        scroller.landed()
        XCTAssertFalse(leaves(2_200, before: 2_050, 0.1))
    }

    func testAnOldOpeningHoldsNothing() {
        tap(300)
        XCTAssertFalse(leaves(2_900, before: 2_000, 3))
    }

    // MARK: Opened without a touch

    private func onScreen() -> UIScrollView {
        let view = UIScrollView(frame: CGRect(x: 0, y: 0, width: 390, height: room))
        view.contentSize = CGSize(width: 390, height: 2_000)
        view.contentOffset.y = 1_300
        scroller.view = view
        return view
    }

    func testOpenedWithNoTouchItIsTakenToBeMidScreen() {
        let view = onScreen()
        scroller.toggled(opens: true, now: start)
        XCTAssertFalse(leaves(2_340, before: 2_000))
        scroller.toggled(opens: true, now: start)
        XCTAssertTrue(leaves(2_360, before: 2_000))
        withExtendedLifetime(view) {}
    }

    func testAnOldTouchIsNotWhereItOpened() {
        let view = onScreen()
        scroller.touched(1_350)
        scroller.lifted(now: at(-10))
        scroller.toggled(opens: true, now: start)
        XCTAssertFalse(leaves(2_100, before: 2_000), "mid screen, not 50 down")
        withExtendedLifetime(view) {}
    }

    func testAFingerStillDownIsWhereItOpens() {
        scroller.touched(1_400)
        scroller.toggled(opens: true, now: start)
        XCTAssertTrue(leaves(2_150, before: 2_000))
    }

    // MARK: A scroll on its way

    func testItRestsWhereItIsByAScrollThatMoves() {
        final class Moves: NSObject, UIScrollViewDelegate {
            var seen: [CGFloat] = []
            func scrollViewDidScroll(_ view: UIScrollView) { seen.append(view.contentOffset.y) }
        }
        let view = onScreen(), moves = Moves()
        view.delegate = moves
        scroller.rest()
        XCTAssertEqual(view.contentOffset.y, 1_300)
        XCTAssertTrue(moves.seen.contains { $0 != 1_300 })
        withExtendedLifetime(moves) {}
    }

    // MARK: Under the prompt line

    func testUnderThePromptLineIsOffScreen() {
        tap(300)
        XCTAssertFalse(leaves(2_280, before: 2_000))
        tap(300)
        XCTAssertTrue(leaves(2_280, before: 2_000, above: 40))
    }

    // MARK: What the controls call

    func testControlsTellTheListTheyAreIn() {
        ReaderToggles()(opens: true)
        ReaderToggles().filled()
        let toggles = ReaderToggles(list: scroller)
        XCTAssertEqual(toggles, ReaderToggles(list: scroller))
        XCTAssertNotEqual(toggles, ReaderToggles())
        scroller.touched(1_400)
        toggles(opens: true)
        XCTAssertTrue(scroller.leaves(content(2_150, before: 2_000), room: room, above: 0))
    }
}
