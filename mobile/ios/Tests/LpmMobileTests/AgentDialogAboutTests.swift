import XCTest
@testable import LpmMobile

/// The desktop's agentDialogAbout.test.ts.
final class AgentDialogAboutTests: XCTestCase {
    private func about(_ details: [String], _ more: [String] = []) -> [[String]] {
        let about = AgentDialog(id: "d", question: "", details: details, options: [], more: more).about
        return [about.why, about.what]
    }

    func testTellsClaudeCodesCommandFromItsTitleAndDescription() {
        XCTAssertEqual(about(["Bash command", "Clears the old build", "rm -rf dist"], ["  && git push -f"]),
                       [["Clears the old build"], ["rm -rf dist", "  && git push -f"]])
        XCTAssertEqual(about(["Bash command", "make train"]), [[], ["make train"]])
    }

    func testTellsCodexsCommandFromItsReason() {
        XCTAssertEqual(about(["Environment: local", "Reason: Publish it?", "$ npm publish"], ["--tag next"]),
                       [["Environment: local", "Reason: Publish it?"], ["$ npm publish", "--tag next"]])
    }

    func testSaysWhatACommandIsForOnlyWhenTheAgentDoes() {
        func purpose(_ details: [String]) -> String? {
            AgentDialog(id: "d", question: "", details: details, options: []).commandPurpose
        }
        XCTAssertEqual(purpose(["Bash command", "Clears the old build", "rm -rf dist"]), "Clears the old build")
        XCTAssertNil(purpose(["Bash command", "make train"]))
        XCTAssertEqual(purpose(["Environment: local", "Reason: Publish it?", "$ npm publish"]), "Publish it?")
        XCTAssertNil(purpose(["Environment: local", "$ npm publish"]))
        XCTAssertNil(purpose(["Fetch", "Claude wants to fetch content from example.com"]))
    }

    func testTakesAnythingElseAsWhatItsAbout() {
        XCTAssertEqual(about(["Create file", "notes.md"]), [[], ["Create file", "notes.md"]])
        XCTAssertEqual(about([]), [[], []])
    }

    func testCountsTheLinesStillBelow() {
        XCTAssertEqual(AskLinesLeft.count(bottom: 200, viewport: 200, line: 16), 0)
        XCTAssertEqual(AskLinesLeft.count(bottom: 576, viewport: 240, line: 16), 23)
        XCTAssertEqual(AskLinesLeft.count(bottom: 240, viewport: 0, line: 16), 0)
    }
}
