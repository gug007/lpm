import XCTest
@testable import LpmMobile

final class PrAsDraftTests: XCTestCase {
    func testAProjectKeepsItsLastChoice() throws {
        let name = "PrAsDraftTests"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: name))
        defer { defaults.removePersistentDomain(forName: name) }
        let mac = UUID()
        func choice(_ mac: UUID, _ project: String) -> PrAsDraft { PrAsDraft(mac: mac, project: project, defaults: defaults) }
        XCTAssertFalse(choice(mac, "storefront").on)
        choice(mac, "storefront").remember(true)
        XCTAssertTrue(choice(mac, "storefront").on)
        XCTAssertFalse(choice(mac, "blog").on)
        XCTAssertFalse(choice(UUID(), "storefront").on)
        choice(mac, "storefront").remember(false)
        XCTAssertFalse(choice(mac, "storefront").on)
    }

    func testADraftIsAskedForOnlyWhenOn() {
        let draft = Wire.gitCreatePr(project: "a", title: "T", body: "B", draft: true, closeIssue: nil)
        XCTAssertTrue(draft.contains(#""draft":true"#))
        XCTAssertFalse(Wire.gitCreatePr(project: "a", title: "T", body: "B", draft: false, closeIssue: nil).contains("draft"))
    }
}

final class NewBranchNoteTests: XCTestCase {
    func testSaysWhereItStartsAndWhatComesAlong() {
        XCTAssertEqual(newBranchNote(from: "main", uncommitted: 0), "Starts from main and switches to it.")
        XCTAssertEqual(newBranchNote(from: "main", uncommitted: 1),
                       "Starts from main and switches to it. Your uncommitted file comes along.")
        XCTAssertEqual(newBranchNote(from: "feat/x", uncommitted: 4),
                       "Starts from feat/x and switches to it. Your 4 uncommitted files come along.")
        XCTAssertEqual(newBranchNote(from: "", uncommitted: 0), "Starts from what’s checked out and switches to it.")
    }
}
