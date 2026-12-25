import XCTest
@testable import LpmMobile

/// "Run in duplicates" in the Duplicate sheet: who the prompt's title and note say gets it.
final class RunPromptTests: XCTestCase {
    private func words(_ copies: Int, copiesPrompted: Bool = true, files: Int = 0) -> RunPromptWords {
        RunPromptWords(name: "Web", copies: copies, copiesPrompted: copiesPrompted, files: files)
    }

    func testTheTitleCountsTheProjectAsARun() {
        XCTAssertEqual(words(1).title, "Prompt for both runs")
        XCTAssertEqual(words(2).title, "Prompt for all 3 runs")
        XCTAssertEqual(words(50).title, "Prompt for all 51 runs")
    }

    func testTheNoteSaysWhereEachRunGetsIt() {
        XCTAssertEqual(words(1).note("Fix it"), "Web gets it in its open terminal, the copy once it's ready.")
        XCTAssertEqual(words(2).note("Fix it"), "Web gets it in its open terminal, the copies once they're ready.")
    }

    func testOnlyTheProjectGetsItWhenTheCopiesRunNoAgent() {
        XCTAssertEqual(words(2, copiesPrompted: false).title, "Prompt for Web")
        XCTAssertEqual(words(2, copiesPrompted: false).note("Fix it"), "Only Web gets this prompt, in its open terminal.")
    }

    func testTheNoteSaysTheFilesGoAlong() {
        XCTAssertEqual(words(1, files: 1).note("Fix it"),
                       "Web gets it in its open terminal, the copy once it's ready. The attached file goes with it.")
        XCTAssertEqual(words(2, copiesPrompted: false, files: 2).note("Fix it"),
                       "Only Web gets this prompt, in its open terminal. The 2 attached files go with it.")
    }

    func testABlankPromptIsSentNowhere() {
        for prompt in ["", " \n "] {
            XCTAssertEqual(words(1, files: 1).note(prompt), "Nothing is sent while this is blank.")
            XCTAssertEqual(words(2, copiesPrompted: false).note(prompt), "Nothing is sent while this is blank.")
        }
    }
}
