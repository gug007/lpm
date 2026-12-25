import XCTest
@testable import LpmMobile

/// Discarding one file: a file the last commit doesn't have is deleted, and says so.
@MainActor
final class DiscardFilePromptTests: XCTestCase {
    private func prompt(_ status: String, _ path: String = "src/lib/stripe.ts") -> DiscardFilePrompt {
        DiscardFilePrompt(GitFile(["path": path, "status": status]))
    }

    func testANewFileIsDeletedStagedOrNot() {
        for status in ["untracked", "added"] {
            let ask = prompt(status)
            XCTAssertEqual(ask.title, "Delete stripe.ts?")
            XCTAssertEqual(ask.confirm, "Delete File")
            XCTAssertEqual(ask.message, "src/lib/stripe.ts is a new file, so discarding it deletes it. "
                + "lpm keeps a copy on the Mac for 7 days, so you can undo it.")
        }
    }

    func testAnyOtherFileGoesBackToTheLastCommit() {
        for status in ["modified", "renamed", "deleted"] {
            let ask = prompt(status)
            XCTAssertEqual(ask.title, "Discard changes to stripe.ts?")
            XCTAssertEqual(ask.confirm, "Discard Changes")
            XCTAssertTrue(ask.message.hasPrefix("src/lib/stripe.ts goes back to how it was at the last commit."))
        }
    }

    func testTheNoticeSaysWhatHappened() {
        let git = AppModel().git
        git.discardFile("storefront", prompt("untracked"))
        git.finishDiscardFiles("storefront", paths: ["src/lib/stripe.ts"], undo: "discard-1", error: nil)
        XCTAssertEqual(git.notice["storefront"]?.text, "Deleted stripe.ts")
        XCTAssertEqual(git.notice["storefront"]?.discardedCopy, "discard-1")

        git.discardFile("storefront", prompt("modified"))
        git.finishDiscardFiles("storefront", paths: ["src/lib/stripe.ts"], undo: nil, error: nil)
        XCTAssertEqual(git.notice["storefront"]?.text, "Discarded changes to stripe.ts")
    }

    func testAFailedDiscardLeavesNothingForTheNextNotice() {
        let git = AppModel().git
        git.discardFile("storefront", prompt("untracked"))
        git.finishDiscardFiles("storefront", paths: ["src/lib/stripe.ts"], undo: nil, error: "No copy")
        XCTAssertNil(git.notice["storefront"])
        XCTAssertEqual(git.opError["storefront"]?.message, "No copy")
        XCTAssertNil(git.discardingFile["storefront"])
    }
}
