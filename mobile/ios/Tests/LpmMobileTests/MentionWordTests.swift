import XCTest
@testable import LpmMobile

final class MentionWordTests: XCTestCase {
    private struct Row: Identifiable { let id: String }

    private func found(_ fragment: String, _ word: MentionWord, in rows: [String]) -> [String] {
        rows.map(Row.init).found(by: fragment, word: word) { $0.id.localizedCaseInsensitiveContains(fragment) }.map(\.id)
    }

    func testTheRowsOwnWordListsThemAllAfterTheirNames() {
        XCTAssertEqual(found("logs", .logs, in: ["web", "api"]), ["web", "api"])
        XCTAssertEqual(found("LOG", .logs, in: ["web", "logship", "api"]), ["logship", "web", "api"])
        XCTAssertEqual(found("branch", .branches, in: ["main"]), ["main"])
    }

    func testAnyOtherWordOrASingleLetterOnlyFindsNames() {
        XCTAssertEqual(found("l", .logs, in: ["web", "local"]), ["local"])
        XCTAssertEqual(found("issue", .logs, in: ["web"]), [])
        XCTAssertEqual(found("logsx", .logs, in: ["web"]), [])
    }

    func testIssuesAndNotesAnswerToTheirs() {
        let issue = RepoIssue(["number": 42, "title": "Cart badge"])!
        XCTAssertEqual([issue].matching("issue"), [issue])
        XCTAssertEqual([issue].matching("notes"), [])
        let note = MentionNote(["id": "n", "ts": 1, "text": "Migrate first"])
        XCTAssertEqual([note].matching("note"), [note])
    }
}
