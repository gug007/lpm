import XCTest
@testable import LpmMobile

/// The two versions of a conflicted file, called by their branches, and what the panel
/// says of a merge, a rebase and a pull that stopped.
@MainActor
final class GitConflictSidesTests: XCTestCase {
    private func shorts(_ source: String, _ target: String) -> [String] {
        let sides = GitConflictSides(source: source, branch: "", rebasing: false, into: target)
        return [sides.keep.short, sides.take.short]
    }

    private func merge(_ more: [String: Any] = [:]) throws -> GitMergeState {
        let files: [[String: Any]] = [
            ["path": "a.ts", "conflicts": 2, "firstLine": 4, "resolved": false],
            ["path": "b.ts", "conflicts": 0, "firstLine": 0, "resolved": true],
            ["path": "c.ts", "conflicts": 0, "firstLine": 0, "resolved": false, "unmarked": "theirsDeleted"],
        ]
        let base: [String: Any] = ["merging": true, "source": "main", "files": files]
        return try XCTUnwrap(GitMergeState(base.merging(more) { $1 }))
    }

    func testTheSidesGoByTheLastPartOfTheirBranches() {
        XCTAssertEqual(shorts("main", "feat/billing-flow"), ["billing-flow", "main"])
        let sides = GitConflictSides(source: "main", branch: "", rebasing: false, into: "feat/billing-flow")
        XCTAssertEqual(sides.keep, .init(side: .ours, name: "feat/billing-flow", short: "billing-flow"))
        XCTAssertEqual(sides.take, .init(side: .theirs, name: "main", short: "main"))
    }

    func testTheyStayApartWhenBothEndTheSame() {
        XCTAssertEqual(shorts("origin/main", "main"), ["main", "origin/main"])
        XCTAssertEqual(shorts("origin/feat/login", "feat/login"), ["login", "origin/login"])
        XCTAssertEqual(shorts("fix/login", "feat/login"), ["feat/login", "fix/login"])
        XCTAssertEqual(shorts("main", "main"), ["local main", "remote main"])
    }

    func testALongNameIsCutInItsMiddle() {
        XCTAssertEqual(shorts("main", "exp/data-loading-pipeline-v3")[0], "data-loa…pipeline-v3")
        XCTAssertEqual(shorts("", "main"), ["main", "incoming"])
    }

    func testARebaseSwapsWhatGitCallsThem() throws {
        let state = try merge(["merging": false, "rebasing": true, "source": "origin/feat", "branch": "feat"])
        let sides = GitConflictSides(state, into: "")
        XCTAssertEqual(sides.keep, .init(side: .theirs, name: "feat", short: "feat"))
        XCTAssertEqual(sides.take, .init(side: .ours, name: "origin/feat", short: "origin/feat"))
        XCTAssertTrue(state.open)
        XCTAssertEqual(state.verb, "rebase")
        XCTAssertEqual(state.title(into: "HEAD"), "Rebasing feat onto origin/feat")
    }

    func testEachFileSaysHowItStands() throws {
        let state = try merge()
        let sides = GitConflictSides(state, into: "feat/x")
        XCTAssertEqual(state.files.map { $0.label(sides, used: nil) }, ["2 conflicts", "resolved", "deleted in main"])
        XCTAssertEqual(state.files[1].label(sides, used: .ours), "resolved · kept x")
        XCTAssertEqual(state.files[1].label(sides, used: .theirs), "resolved · took main")
        XCTAssertEqual(state.title(into: "feat/x"), "Merging main into feat/x")
    }

    func testAPullThatStoppedOffersToUndoItself() {
        let said = "The pull stopped on conflicts in src/a.b.ts, c.ts. Resolve them to finish it, or abort the merge to undo the pull."
        XCTAssertEqual(GitOpError.pullStopped(said),
                       GitOpError(title: "Pull failed", message: "The pull stopped on conflicts in src/a.b.ts, c.ts.",
                                  conflicts: .stopped))
        XCTAssertNil(GitOpError.pullStopped("fatal: no upstream"))

        let store = GitReviewStore()
        store.finishPull("web", error: said)
        XCTAssertEqual(store.opError["web"]?.conflicts, .stopped)
        store.finishPull("web", error: "Pulled, but your local changes conflict in a.ts.")
        XCTAssertEqual(store.opError["web"]?.conflicts, .landed)
        store.finishPull("web", error: "fatal: no upstream")
        XCTAssertNil(store.opError["web"]?.conflicts)
    }

    func testAContinuedRebaseSaysHowFarItGot() throws {
        let store = GitReviewStore()
        let state = try merge(["merging": false, "rebasing": true, "source": "main", "branch": "feat/x"])
        store.conflictOps["web"] = .commit(state)
        store.finishConflictOp("web", "gitMergeContinue", error: nil)
        XCTAssertNil(store.notice["web"])
        store.applyMerge("web", state)
        XCTAssertEqual(store.notice["web"]?.text, "The next commit has conflicts too")

        store.conflictOps["web"] = .commit(state)
        store.finishConflictOp("web", "gitMergeContinue", error: nil)
        store.applyMerge("web", nil)
        XCTAssertEqual(store.notice["web"]?.text, "Rebased feat/x")
    }
}
