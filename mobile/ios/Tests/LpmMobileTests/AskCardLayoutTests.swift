import XCTest
@testable import LpmMobile

final class AskCardLayoutTests: XCTestCase {
    func testLeavesACardThatFitsAsItIs() {
        XCTAssertEqual(AskCardLayout.fitted([20, 200, 120], yielding: 1, room: 400), [20, 200, 120])
    }

    func testTakesWhatIsMissingFromWhatTheQuestionIsAbout() {
        XCTAssertEqual(AskCardLayout.fitted([20, 600, 120], yielding: 1, room: 400), [20, 260, 120])
    }

    func testKeepsAFewLinesOfItAndAShortOneWhole() {
        XCTAssertEqual(AskCardLayout.fitted([20, 600, 300], yielding: 1, room: 350), [20, 96, 300])
        XCTAssertEqual(AskCardLayout.fitted([20, 40, 300], yielding: 1, room: 200), [20, 40, 300])
    }
}
