import XCTest
@testable import LpmMobile

/// The Remove question's words, as the desktop's delete dialogs have them.
final class CopyRemovalTests: XCTestCase {
    private func project(_ name: String) -> Project { Project(["name": name, "parentName": "shop"]) }

    private func snapshot(_ only: [String: Any]? = nil, files: [(String, String)] = []) -> GitSnapshot {
        var o: [String: Any] = ["isRepo": true, "files": files.map { ["path": $0.0, "status": $0.1] }]
        o["onlyHere"] = only.map { ["commits": 0, "offHead": 0, "stashes": 0, "head": "abc"].merging($0) { $1 } }
        return GitSnapshot(o)
    }

    private func pullRequest(_ more: [String: Any] = [:]) -> CopyRemoval.PullRequest {
        .answered(MergedCopy(["project": "a", "number": 41].merging(more) { $1 }))
    }

    private func said(_ snapshot: GitSnapshot, _ pullRequest: CopyRemoval.PullRequest = .unasked) -> String {
        let going = CopyRemoval.Going(project: project("a"), snapshot: snapshot, checking: false, cleanup: "",
                                      pullRequest: pullRequest)
        let deletes = "This deletes “a” and its folder from disk. This can't be undone.\n\n"
        let text = CopyRemoval.message(for: going)
        return text.hasPrefix(deletes) ? String(text.dropFirst(deletes.count)) : text
    }

    func testAMergedPullRequestWithEveryCommitCalmsTheWarning() {
        let four = snapshot(["commits": 4])
        XCTAssertEqual(said(four, .answered(nil)), "Work that exists only here:\n• 4 commits found nowhere else")
        XCTAssertEqual(said(four, .asking), "Checking whether its 4 commits are merged…")
        XCTAssertEqual(said(four, pullRequest()), "Pull request #41 is merged with all 4 commits. Nothing is lost.")
        XCTAssertEqual(said(snapshot(["commits": 1]), pullRequest(["host": "gitlab"])),
                       "Merge request !41 is merged with its commit. Nothing is lost.")
    }

    func testAnythingElseInItIsStillLost() {
        XCTAssertEqual(said(snapshot(["commits": 4], files: [("src/a.ts", "modified")]), pullRequest()), """
        Work that exists only here:
        • 1 changed file not committed
        src/a.ts

        Pull request #41 is merged with all 4 commits.
        """)
        XCTAssertEqual(said(snapshot(["commits": 5, "offHead": 1, "stashes": 2]), pullRequest()), """
        Work that exists only here:
        • 2 stashes
        • 1 commit found nowhere else

        Pull request #41 is merged with all 4 commits.
        """)
    }

    func testTheFirstFiveFilesOfEachKindAreNamed() {
        let changed = (1...9).map { ("src/\($0).ts", "modified") }
        XCTAssertEqual(said(snapshot(files: changed + [("tmp/debug.log", "untracked")])), """
        Work that exists only here:
        • 9 changed files not committed
        src/1.ts
        src/2.ts
        src/3.ts
        src/4.ts
        src/5.ts
        and 4 more
        • 1 untracked file
        tmp/debug.log
        """)
        XCTAssertEqual(CopyRemoval.cutPath("src/components/settings/billing/PlanCard.tsx", to: 33),
                       "src/components/sett…/PlanCard.tsx")
        XCTAssertEqual(CopyRemoval.cutPath("db/20261225_add_stripe_webhook_signature_checks.sql", to: 33).count, 33)
    }

    func testCopiesWithWorkToLoseComeFirstOnceAllAreChecked() {
        func going(_ name: String, _ snapshot: GitSnapshot, checking: Bool = false) -> CopyRemoval.Going {
            CopyRemoval.Going(project: project(name), snapshot: snapshot, checking: checking, cleanup: "",
                              pullRequest: pullRequest())
        }
        let a = going("a", snapshot(["commits": 2]))
        let b = going("b", snapshot(["commits": 2, "stashes": 1], files: [("x.ts", "modified")]))
        XCTAssertEqual(CopyRemoval.message(forMerged: [a, b]), """
        This deletes 2 copies and their folders from disk. This can't be undone.

        1 of 2 has unsaved work:
        • b: 1 changed file not committed, 1 stash
        • a
        """)
        let waiting = CopyRemoval.byRisk([a, b, going("c", snapshot([:]), checking: true)])
        XCTAssertEqual(waiting.copies.map(\.project.name), ["a", "b", "c"])
        XCTAssertEqual(waiting.atRisk, 0)
        let older = CopyRemoval.Going(project: project("old"), snapshot: snapshot(files: [("x.ts", "modified")]),
                                      checking: false, cleanup: "")
        XCTAssertEqual(CopyRemoval.byRisk([a, older]).atRisk, 0, "a Mac that doesn't count stashes keeps the order")
    }

    func testACopyTheMacCouldntReadIsNotPassedForASafeOne() {
        let broken = GitSnapshot(["isRepo": false, "unreadable": true])
        XCTAssertEqual(said(broken), "Couldn't check for unsaved work.")
        let plain = "This deletes “a” and its folder from disk. This can't be undone."
        XCTAssertEqual(said(GitSnapshot(["isRepo": false])), plain, "no Git at all, or an older Mac")

        func going(_ name: String, _ snapshot: GitSnapshot, checking: Bool = false) -> CopyRemoval.Going {
            CopyRemoval.Going(project: project(name), snapshot: snapshot, checking: checking, cleanup: "")
        }
        let safe = going("a", snapshot([:])), unknown = going("b", broken)
        let edited = going("c", snapshot([:], files: [("x.ts", "modified")]))
        XCTAssertEqual(CopyRemoval.message(forMerged: [safe, unknown, edited]), """
        This deletes 3 copies and their folders from disk. This can't be undone.

        2 of 3 may have unsaved work:
        • c: 1 changed file not committed
        • b: couldn't check
        • a
        """)
        XCTAssertEqual(CopyRemoval.byRisk([safe, unknown]).atRisk, 1)
        XCTAssertFalse(going("b", broken, checking: true).isUnknown, "not while it is looked at again")
    }

    /// `after` is what the phone still held when the last look got no answer.
    private func unanswered(_ name: String, after held: GitSnapshot?, checking: Bool = false) -> CopyRemoval.Going {
        CopyRemoval.Going(project: project(name), snapshot: held, checking: checking, cleanup: "", failed: true)
    }

    func testACheckWithoutAnAnswerIsNotPassedForASafeCopy() {
        let deletes = "This deletes “a” and its folder from disk. This can't be undone."
        let unsure = "\(deletes)\n\nCouldn't check for unsaved work."
        let edited = snapshot(["stashes": 1], files: [("src/a.ts", "modified")])
        XCTAssertEqual(CopyRemoval.message(for: unanswered("a", after: nil)), unsure)
        XCTAssertEqual(CopyRemoval.message(for: unanswered("a", after: snapshot([:]))), unsure, "an old clean one")
        XCTAssertEqual(CopyRemoval.message(for: unanswered("a", after: GitSnapshot(["isRepo": false]))), unsure)
        XCTAssertEqual(CopyRemoval.message(for: unanswered("a", after: edited)),
                       "\(unsure) Last seen here:\n• 1 changed file not committed\nsrc/a.ts\n• 1 stash")
        XCTAssertEqual(CopyRemoval.message(for: unanswered("a", after: edited, checking: true)),
                       "\(deletes)\n\nChecking for unsaved work…")
    }

    func testCopiesWithoutAnAnswerCountWithTheRiskyOnes() {
        let edited = snapshot([:], files: [("x.ts", "modified")])
        let safe = CopyRemoval.Going(project: project("a"), snapshot: snapshot([:]), checking: false, cleanup: "")
        let copies = [safe, unanswered("b", after: nil), unanswered("c", after: edited), unanswered("d", after: snapshot([:]))]
        XCTAssertEqual(CopyRemoval.message(forMerged: copies), """
        This deletes 4 copies and their folders from disk. This can't be undone.

        3 of 4 may have unsaved work:
        • c: couldn't check, last seen with 1 changed file not committed
        • b: couldn't check
        • d: couldn't check
        • a
        """)
    }

    @MainActor
    func testTheStoreKnowsWhichLoadGotNoAnswer() {
        let model = AppModel(), copy = project("a")
        func now() -> CopyRemoval.Going { model.going(copy, pullRequest: nil, isChecked: true) }
        model.git.load("a")
        XCTAssertTrue(now().checking)
        model.git.giveUpLoading("a")
        XCTAssertTrue(now().isUnknown, "no answer and nothing held")

        model.git.load("a")
        model.git.applySnapshot("a", snapshot([:]), error: nil)
        XCTAssertFalse(now().isUnknown)
        model.git.load("a")
        XCTAssertFalse(now().isUnknown, "still looking")
        model.git.giveUpLoading("a")
        XCTAssertNotNil(now().snapshot)
        XCTAssertTrue(now().isUnknown, "the one held is from before")

        model.git.load("a")
        model.git.applySnapshot("a", nil, error: "project not found")
        XCTAssertTrue(now().isUnknown, "the Mac answered with an error")
        model.git.applySnapshot("a", GitSnapshot(["isRepo": false]), error: nil)
        XCTAssertFalse(now().isUnknown, "a folder with no Git")
    }

    @MainActor
    func testTheDemoMacCantReadACopyWhoseGitFolderIsBroken() throws {
        let server = DemoServer(), copy = "storefront-2"
        server.demoAddProject(name: copy, copyOf: "storefront")
        XCTAssertFalse(GitSnapshot(server.world.gitSnapshotPayload(copy)).unreadable)
        let shell = try XCTUnwrap(server.world.terminals[copy]?.first { $0.cli.isEmpty }?.id)
        server.receive(Wire.json(["t": "in", "id": shell, "d": "rm .git/HEAD\r"]))
        let going = CopyRemoval.Going(project: project(copy), snapshot: GitSnapshot(server.world.gitSnapshotPayload(copy)),
                                      checking: false, cleanup: "")
        XCTAssertTrue(CopyRemoval.message(for: going).hasSuffix("\n\nCouldn't check for unsaved work."))
        XCTAssertFalse(GitSnapshot(server.world.gitSnapshotPayload("storefront")).unreadable)
    }

    func testAnOlderMacSaysNothingOfPullRequests() {
        let older = GitSnapshot(["isRepo": true, "onlyHere": ["commits": 3, "offHead": 1]])
        XCTAssertNil(older.onlyHere?.head)
        XCTAssertEqual(said(older), "Work that exists only here:\n• 3 commits found nowhere else")
    }
}
