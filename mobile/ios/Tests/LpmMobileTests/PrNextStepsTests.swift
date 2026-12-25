import XCTest
@testable import LpmMobile

/// What the phone says and offers around a pull request, in the desktop's words: the
/// files a new one leaves out, a comment that is cut, how the pull after Update Branch
/// went, and going back to the base branch once it's merged.
@MainActor
final class PrNextStepsTests: XCTestCase {
    private let model = AppModel()
    private let web = Project(["name": "web"])
    private let key = PrKey(project: "web", number: 42)

    private func onBranch(_ branch: String, detached: Bool = false) {
        model.git.applySnapshot("web", GitSnapshot(["isRepo": true, "branch": branch, "detached": detached]), error: nil)
    }

    private func checks(base: String? = "main", number: Int = 42) {
        var merge: [String: Any] = ["mergeable": "MERGEABLE", "state": "CLEAN"]
        merge["base"] = base
        model.gitChecks.apply("web", checks: GitChecks(["branch": "feature", "pr": [
            "number": number, "url": "https://github.com/acme/web/pull/\(number)", "title": "Checkout", "merge": merge,
        ]]), error: nil)
    }

    // MARK: what isn't committed

    func testTheNoteCountsWhatStaysOut() {
        XCTAssertEqual(PrUncommittedNote.text(2),
                       "2 changed files aren't committed, so they won't be in this pull request.")
        XCTAssertEqual(PrUncommittedNote.button(2), "Commit them")
        XCTAssertEqual(PrUncommittedNote.text(1),
                       "1 changed file isn't committed, so it won't be in this pull request.")
        XCTAssertEqual(PrUncommittedNote.button(1), "Commit it")
    }

    // MARK: a long comment

    func testOnlyACutCommentOpens() {
        XCTAssertTrue(PrCommentText.isCut(80, of: 140))
        XCTAssertFalse(PrCommentText.isCut(60, of: 60))
        XCTAssertFalse(PrCommentText.isCut(60, of: 60.5))
    }

    func testTheButtonNamesWhoseCommentItOpens() {
        XCTAssertEqual(PrCommentText.label(open: false, author: "maria"), "Show more of maria's comment")
        XCTAssertEqual(PrCommentText.label(open: true, author: "maria"), "Show less of maria's comment")
    }

    // MARK: Update Branch

    private func updated(_ extra: [String: Any], fromMenu: Bool = false) {
        if fromMenu { model.prReview.updateFromMenu.insert(key) }
        model.prReview.apply(PrReply(["t": "prUpdateBranch", "project": "web", "number": 42, "ok": true]
            .merging(extra) { $1 }))
    }

    private static let brought = "Brought in the latest changes from main. Checks run again."

    func testItSaysHowThePullWent() {
        checks()
        for (pulled, line) in [
            ("here", "The new commit is in this folder too."),
            ("changes", "This folder has uncommitted changes, so the new commit wasn't pulled. Pull it when you're ready."),
            ("unpushed",
             "This folder has commits you haven't pushed, so the new commit wasn't pulled. Pull it when you're ready."),
            ("failed", "The new commit couldn't be pulled into this folder. Pull it when you're ready."),
        ] {
            updated(["upToDate": false, "pulled": pulled])
            XCTAssertEqual(model.prReview.updated["web"], "\(Self.brought) \(line)")
        }
    }

    func testItSaysNothingOfAPullThatDidntConcernTheFolder() {
        checks()
        for extra in [["upToDate": false], ["upToDate": false, "pulled": "otherBranch"],
                      ["upToDate": false, "pulled": NSNull()], ["upToDate": false, "pulled": "later"]] as [[String: Any]] {
            updated(extra)
            XCTAssertEqual(model.prReview.updated["web"], Self.brought)
        }
        updated(["upToDate": true, "pulled": "here"])
        XCTAssertEqual(model.prReview.updated["web"], "Already up to date with main.")
    }

    func testFromTheMenuTheNoticeCarriesTheLine() {
        checks()
        updated(["upToDate": false, "pulled": "here"], fromMenu: true)
        XCTAssertEqual(model.git.notice["web"]?.text, "Branch updated with main")
        XCTAssertEqual(model.git.notice["web"]?.detail, "The new commit is in this folder too.")
        XCTAssertEqual(model.git.notice["web"]?.seconds, 6)
        updated(["upToDate": false], fromMenu: true)
        XCTAssertNil(model.git.notice["web"]?.detail)
    }

    // MARK: back to the base branch

    private func offered(_ project: Project? = nil) -> String? {
        model.gitChecks.merged["web"].flatMap { model.gitChecks.baseToSwitch(project ?? web, after: $0) }
    }

    func testAMergeOffersItsBaseBranch() {
        onBranch("feature")
        checks()
        model.gitChecks.applyMerge("web", number: 42, deletedBranch: true, error: nil)
        XCTAssertEqual(offered(), "main")
        XCTAssertNil(offered(Project(["name": "web", "worktree": true])))
        onBranch("other")
        XCTAssertNil(offered())
        onBranch("feature", detached: true)
        XCTAssertNil(offered())
        onBranch("main")
        XCTAssertNil(offered())
    }

    func testABaseTheMacDoesntNameIsntOffered() {
        onBranch("feature")
        checks(base: nil)
        model.gitChecks.applyMerge("web", number: 42, deletedBranch: true, error: nil)
        XCTAssertNil(offered())
    }

    private func waited(_ extra: [String: Any] = [:]) throws {
        let watch = try XCTUnwrap(GitMergeWatch(["number": 42, "title": "Checkout", "state": "merged"]
            .merging(extra) { $1 }))
        model.gitChecks.applyMergeWatch("web", watch: watch)
    }

    func testAMergeThatWaitedOffersItsBaseBranchToo() throws {
        onBranch("feature")
        checks(base: nil)
        try waited()
        XCTAssertNil(offered())
        try waited(["base": "develop"])
        XCTAssertEqual(offered(), "develop")
    }

    func testAMergeOfAnotherBranchsPullRequestOffersNothing() throws {
        onBranch("feature")
        checks(number: 7)
        try waited(["base": "main"])
        XCTAssertNil(offered())
    }

    func testSwitchingSaysHowItWent() {
        model.gitAuto.finishSwitch("web", base: "main", error: nil, pullError: nil)
        XCTAssertEqual(model.git.notice["web"]?.text, "Switched to main and pulled the latest changes")
        XCTAssertEqual(model.gitAuto.switchedTick["web"], 1)

        model.gitAuto.finishSwitch("web", base: "main", error: nil, pullError: "No route to host")
        XCTAssertEqual(model.git.opError["web"]?.message, "Switched to main, but pull failed: No route to host")

        model.gitAuto.switchToBase("web", base: "main")
        model.gitAuto.finishSwitch("web", base: "", error: "Uncommitted changes would be lost", pullError: nil)
        XCTAssertEqual(model.gitAuto.switchError["web"], "Switch to main: Uncommitted changes would be lost")
        XCTAssertEqual(model.gitAuto.switchedTick["web"], 2)
    }
}
