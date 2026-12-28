import XCTest
@testable import LpmMobile

final class TerminalScreensTests: XCTestCase {
    private var got: [String] = []

    private func hooks(_ name: String, submitting: @escaping () -> Bool = { false },
                       resume: @escaping () -> Void = {}) -> TerminalHooks {
        TerminalHooks(seed: { _, _, _, _ in }, output: { self.got.append("\(name):\($0)") }, submit: { _ in },
                      capture: { _, _ in }, submitting: submitting, resume: resume)
    }

    private func output(_ screens: TerminalScreens, _ data: String) -> [String] {
        got = []
        screens.live("t").forEach { $0.output(data) }
        return got
    }

    func testAScreenThatIsLeftFollowsTheTerminalUntilItsMessageIsIn() {
        let screens = TerminalScreens()
        let left = NSObject(), back = NSObject()
        var sending = true
        screens.open("t", key: left, hooks: hooks("left", submitting: { sending }))
        XCTAssertEqual(output(screens, "a"), ["left:a"])
        XCTAssertEqual(screens.leave("t", key: left), .unseen)
        XCTAssertNil(screens.current("t"))
        XCTAssertEqual(output(screens, "a"), ["left:a"])
        screens.open("t", key: back, hooks: hooks("back"))
        XCTAssertEqual(output(screens, "b"), ["left:b", "back:b"])
        sending = false
        XCTAssertEqual(output(screens, "c"), ["back:c"])
        XCTAssertEqual(screens.close("t", key: left), .covered)
        XCTAssertEqual(screens.close("t", key: back), .last)
        XCTAssertEqual(output(screens, "d"), [])
    }

    func testACopyThatIsLeftShowsTheOneUnderIt() {
        let screens = TerminalScreens()
        let under = NSObject(), pushed = NSObject()
        screens.open("t", key: under, hooks: hooks("under"))
        screens.open("t", key: pushed, hooks: hooks("pushed", submitting: { true }))
        XCTAssertEqual(screens.leave("t", key: pushed), .revealed)
        XCTAssertEqual(output(screens, "a"), ["under:a", "pushed:a"])
        XCTAssertEqual(screens.close("t", key: under), .unseen)
        XCTAssertEqual(screens.close("t", key: pushed), .last)
    }

    func testOneCopyTypesAtATime() {
        let screens = TerminalScreens()
        let left = NSObject(), back = NSObject()
        var resumed = 0
        screens.open("t", key: left, hooks: hooks("left", submitting: { true }))
        screens.open("t", key: back, hooks: hooks("back", resume: { resumed += 1 }))
        XCTAssertTrue(screens.mayType("t", key: left))
        XCTAssertTrue(screens.mayType("t", key: left))
        XCTAssertFalse(screens.mayType("t", key: back))
        XCTAssertTrue(screens.mayType("other", key: back))
        screens.typed("t", key: back)
        XCTAssertEqual(resumed, 0)
        _ = screens.close("t", key: left)
        XCTAssertEqual(resumed, 1)
        XCTAssertTrue(screens.mayType("t", key: back))
    }

    @MainActor
    func testAPageClosesOnceItsMessageIsInOrInTheEnd() async {
        let page = WebTerminalView.Coordinator(model: AppModel(), termId: "t")
        page.submit("hello")
        XCTAssertTrue(page.submitting)
        let closed = expectation(description: "closed")
        page.whenDelivered(within: 0.05) { closed.fulfill() }
        await fulfillment(of: [closed], timeout: 5)
    }
}
