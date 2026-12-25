import XCTest
@testable import LpmMobile

/// What Changes and the file preview say when there's nothing to show, and what they
/// offer instead.
@MainActor
final class ReviewWithoutFilesTests: XCTestCase {
    func testOnlyScopesThatHoldFilesAreOffered() {
        let some = NothingUncommitted.others { [.turn: 2, .branch: 3][$0] }
        XCTAssertEqual(some.map(\.scope), [.turn, .branch])
        XCTAssertEqual(some.map(\.files), [2, 3])
        XCTAssertEqual(NothingUncommitted.others { $0 == .turn ? 0 : nil }.count, 0)
        XCTAssertEqual(NothingUncommitted.message(others: 2), "Everything here is committed. You can still review:")
        XCTAssertEqual(NothingUncommitted.message(others: 0), "Everything here is committed.")
    }

    func testAMissingFileMayBeOnAnotherBranchOnlyInTheProject() {
        XCTAssertEqual(FilePreviewMissing.message("src/a.ts"),
                       "src/a.ts was moved, renamed or deleted, or isn't on this branch.")
        XCTAssertEqual(FilePreviewMissing.message("/tmp/shot.png"), "/tmp/shot.png was moved, renamed or deleted.")
    }

    func testAMissingFileIsToldFromAFailedRead() {
        func failed(missing: Bool) -> FileFetch {
            let model = AppModel()
            let fetch = FileFetch(project: "storefront", candidates: ["src/a.ts"])
            fetch.start(model: model)
            model.fileFetches.deliver(FileChunk(["reqId": "\(fetch.token):0", "ok": false, "missing": missing,
                                                 "error": "No such file"]))
            return fetch
        }
        XCTAssertTrue(failed(missing: true).missing)
        XCTAssertFalse(failed(missing: false).missing)
        XCTAssertEqual(failed(missing: false).phase, .failed("No such file"))
    }

    func testADiffTheMacCouldNotReadKeepsTheReasonUntilItLoads() {
        let git = AppModel().git
        let key = git.diffKey("storefront", "a.ts")
        git.applyDiff("storefront", path: "a.ts", result: nil, error: "fatal: not a git repository")
        XCTAssertEqual(git.diffError[key], "fatal: not a git repository")
        git.applyDiff("storefront", path: "a.ts", result: GitDiffResult(diff: "", binary: false, truncated: false), error: nil)
        XCTAssertNil(git.diffError[key])
    }
}
