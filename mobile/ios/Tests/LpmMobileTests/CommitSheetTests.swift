import XCTest
@testable import LpmMobile

/// The commit sheet: the hook output it folds, a push that fails under its commit, and
/// the typed message the Mac's took the place of.
@MainActor
final class CommitSheetTests: XCTestCase {
    private let lintStaged = """
    [STARTED] eslint --fix
    [FAILED] eslint --fix [FAILED]
    [FAILED] *.ts — 2 files
    ✖ eslint --fix:

    /repo/src/lib/billing.ts
      12:7   error  'price' is never reassigned. Use 'const' instead  prefer-const
      31:14  error  Unexpected any. Specify a different type          no-explicit-any

    /repo/src/lib/error-page.ts
      8:1    error  Missing return type on function                   explicit-return

    ✖ 3 problems (3 errors, 0 warnings)

    husky - pre-commit script failed (code 1)
    """

    private func shown(_ output: String, root: String = "/repo", files: [String] = []) -> [String] {
        CommitHookPreview.lines(output, root: root, files: files).map {
            $0.file ? "# \($0.text)" : $0.text.trimmingCharacters(in: .whitespaces).components(separatedBy: "  ")[0]
        }
    }

    // MARK: the hook's output

    func testEachErrorIsUnderItsFileWithoutWhatTheHeadlineSays() {
        XCTAssertEqual(shown(lintStaged), ["# src/lib/billing.ts", "12:7", "31:14", "# src/lib/error-page.ts", "8:1"])
    }

    func testFileLinesDontCountTowardTheSixItShows() {
        let output = (0..<8).map { "/repo/f\($0).ts\n  \($0):1  error  x" }.joined(separator: "\n\n")
        let lines = CommitHookPreview.lines(output, root: "/repo", files: [])
        XCTAssertEqual(lines.filter { !$0.file }.count, 6)
        XCTAssertEqual(lines.filter(\.file).count, 6)
    }

    func testAFileIsNamedInsideTheProjectWhereverTheHookRan() {
        let files = ["src/lib/billing.ts"]
        func name(_ path: String, root: String, files: [String] = []) -> String {
            shown("\(path)\n  1:1  error  x", root: root, files: files)[0]
        }
        XCTAssertEqual(name("C:\\Repo\\src\\lib\\billing.ts", root: "c:\\repo"), "# src/lib/billing.ts")
        XCTAssertEqual(name("/home/dev/app/src/lib/billing.ts", root: "", files: files), "# src/lib/billing.ts")
        XCTAssertEqual(name("/elsewhere/other.ts", root: "/repo", files: files), "# /elsewhere/other.ts")
        XCTAssertEqual(name("src/lib/billing.ts", root: "/repo"), "# src/lib/billing.ts")
    }

    func testLinesThatNameTheirOwnFileStayAsTheyAre() {
        let tsc = "src/a.ts(4,7): error TS2322: nope\n\nFound 1 error in src/a.ts:4"
        XCTAssertEqual(CommitHookPreview.lines(tsc, root: "/repo", files: []),
                       [.init(text: "src/a.ts(4,7): error TS2322: nope")])
    }

    func testWithNothingReportedTheLastLinesShowWhatFailedIncluded() {
        XCTAssertEqual(shown("one\ntwo\nthree"), ["one", "two", "three"])
        XCTAssertEqual(shown("[STARTED] test\n✖ npm test:\nno luck"), ["✖ npm test:", "no luck"])
    }

    func testAStoppedCommitsPreviewNamesItsOwnFiles() throws {
        let store = GitReviewStore()
        let reply: [String: Any] = ["hook": "pre-commit", "output": "/w/src/a.ts\n  3:1  error  x"]
        store.commit("web", PendingCommit(message: "fix", files: ["src/a.ts"], push: false))
        store.finishCommit("web", error: "stopped", hook: CommitHookFailure(reply))
        XCTAssertEqual(store.hookFailures["web"]?.preview.map(\.text), ["src/a.ts", "  3:1  error  x"])
        XCTAssertEqual(CommitHookFailure(reply.merging(["root": "/w"]) { $1 })?.preview.first?.text, "src/a.ts")
    }

    // MARK: a commit without its push

    private func unpushed(_ error: String) -> GitReviewStore {
        let store = GitReviewStore()
        store.commit("web", PendingCommit(message: "fix", files: ["a.ts"], push: true))
        store.finishCommit("web", error: nil)
        store.finishPush("web", error: error)
        return store
    }

    func testAFailedPushSaysTheCommitIsInAndWhy() {
        let error = unpushed("""
        warning: something
        ssh: Could not resolve hostname github.com: nodename nor servname provided
        fatal: Could not read from remote repository.
        """).opError["web"]
        XCTAssertEqual(error?.title, "Committed, but not pushed")
        XCTAssertEqual(error?.message, """
        Could not resolve hostname github.com

        warning: something
        fatal: Could not read from remote repository.
        """)
        XCTAssertEqual(error?.repush?.label, "Retry")
        XCTAssertEqual(GitOpError.unpushed("fatal: unable to access 'https://x/': Could not resolve host: x").message,
                       "Could not resolve host: x")
    }

    func testRetryOnlyPushesAndNeverCommitsAgain() {
        let store = unpushed("offline")
        store.commitDrafts["web"] = CommitDraft()
        store.pushAgain("web", .retry)
        XCTAssertNil(store.opError["web"])
        XCTAssertEqual(store.notice["web"]?.text, "Pushing")
        XCTAssertEqual(store.notice["web"]?.busy, true)
        XCTAssertTrue(store.pushing.contains("web"))
        XCTAssertFalse(store.committing.contains("web"))

        store.finishPush("web", error: "still offline")
        XCTAssertNil(store.notice["web"])
        XCTAssertEqual(store.opError["web"]?.title, "Committed, but not pushed")

        store.pushAgain("web", .retry)
        store.finishPush("web", error: nil)
        XCTAssertEqual(store.notice["web"]?.text, "Committed and pushed")
        XCTAssertEqual(store.commitTick["web"], 1)
        XCTAssertNotNil(store.commitDrafts["web"], "a commit begun since keeps its draft")
    }

    func testAPushOriginIsAheadOfPullsFirst() {
        let store = unpushed("origin/main has commits you don't have yet. Pull first, then push.")
        XCTAssertEqual(store.opError["web"]?.repush?.label, "Pull and push")
        store.pushAgain("web", .pullFirst)
        XCTAssertTrue(store.pulling.contains("web"))
        XCTAssertFalse(store.pushing.contains("web"))
        store.finishPull("web", error: nil)
        XCTAssertTrue(store.pushing.contains("web"))
        store.finishPush("web", error: nil)
        XCTAssertEqual(store.notice["web"]?.text, "Pulled and pushed")

        store.pushAgain("web", .pullFirst)
        store.finishPull("web", error: "diverged")
        XCTAssertFalse(store.pushing.contains("web"))
        XCTAssertNil(store.notice["web"])
        XCTAssertEqual(store.opError["web"]?.title, "Pull failed")
    }

    func testAPushOfItsOwnReadsAsBefore() {
        let store = GitReviewStore()
        store.push("web")
        store.finishPush("web", error: "rejected")
        XCTAssertEqual(store.opError["web"], GitOpError(title: "Push failed", message: "rejected"))
        store.push("web")
        store.finishPush("web", error: nil)
        XCTAssertEqual(store.notice["web"]?.text, "Pushed")
    }

    // MARK: the message the Mac's replaced

    func testTheTypedMessageComesBackUntilTheMacsIsEdited() {
        var draft = CommitDraft()
        draft.message = "wip"
        draft.take("feat: plans")
        XCTAssertEqual(draft.replaced, "wip")
        draft.take("feat: add plans")
        XCTAssertEqual(draft.replaced, "wip", "a draft nobody edited isn't worth keeping")
        draft.message += "!"
        XCTAssertNil(draft.replaced)
        draft.take("feat: third")
        XCTAssertEqual(draft.replaced, "feat: add plans!")
        draft.putBack()
        XCTAssertEqual(draft.message, "feat: add plans!")
        XCTAssertNil(draft.replaced)
    }

    func testNothingTypedLeavesNothingToPutBack() {
        var draft = CommitDraft()
        draft.message = "  "
        draft.take("feat: plans")
        XCTAssertNil(draft.replaced)
        XCTAssertEqual(draft.drafted, "feat: plans")
    }
}
