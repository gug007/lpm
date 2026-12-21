import XCTest
@testable import LpmMobile

final class AgentAskTicksTests: XCTestCase {
    private func dialog(_ ticked: Set<String> = [], question: String = "Which pages?") -> AgentDialog {
        let boxes = [("1", "Login"), ("2", "Search"), ("3", "Checkout")]
            .map { ["key": $0.0, "label": $0.1, "checked": ticked.contains($0.0)] as [String: Any] }
        return AgentDialog(["id": "d-\(ticked.sorted())", "question": question, "options": boxes,
                            "submit": ["key": "\t", "label": "Submit"]])!
    }

    func testBoxesTickedInARowGoOneByOneThenSubmit() {
        let first = dialog()
        var ticks = AgentAskTicks(first.options[0], in: first)!
        XCTAssertTrue(ticks.add(first.options[1]))
        XCTAssertTrue(ticks.add(first.options[2]))
        XCTAssertEqual(first.options.map { ticks.shown($0) }, [true, true, true])
        XCTAssertTrue(ticks.open)
        XCTAssertTrue(ticks.add(first.submit!))
        XCTAssertFalse(ticks.open)
        XCTAssertFalse(ticks.add(first.options[0]), "nothing follows Submit")

        XCTAssertEqual(ticks.next(in: dialog(["1"]))?.key, "2")
        XCTAssertEqual(ticks.next(in: dialog(["1", "2"]))?.key, "3")
        XCTAssertEqual(ticks.next(in: dialog(["1", "2", "3"]))?.key, "\t")
        XCTAssertTrue(ticks.submits)
        XCTAssertNil(ticks.next(in: nil))
    }

    func testABoxTappedTwiceIsClearedAgain() {
        let first = dialog()
        var ticks = AgentAskTicks(first.options[0], in: first)!
        XCTAssertTrue(ticks.add(first.options[0]))
        XCTAssertEqual(ticks.shown(first.options[0]), false)
        XCTAssertEqual(ticks.next(in: dialog(["1"]))?.key, "1")
        XCTAssertNil(ticks.next(in: dialog()))
    }

    func testABoxThatStandsAsWantedIsLeftAlone() {
        let first = dialog()
        var ticks = AgentAskTicks(first.options[0], in: first)!
        XCTAssertTrue(ticks.add(first.options[1]))
        XCTAssertTrue(ticks.add(first.options[2]))
        XCTAssertEqual(ticks.next(in: dialog(["1", "2"]))?.key, "3")
    }

    func testAnotherQuestionTakesNoneOfThem() {
        let first = dialog()
        var ticks = AgentAskTicks(first.options[0], in: first)!
        XCTAssertTrue(ticks.add(first.options[1]))
        XCTAssertNil(ticks.next(in: dialog(question: "Which browsers?")))
    }

    func testOnlyABoxStartsThem() {
        XCTAssertNil(AgentAskTicks(dialog().submit!, in: dialog()))
    }
}
