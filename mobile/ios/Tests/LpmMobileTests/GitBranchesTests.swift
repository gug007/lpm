import XCTest
@testable import LpmMobile

/// The Switch Branch sheet beyond its list: pull requests by branch, the agents a switch
/// would disturb, and a pull request's text kept for the branch it's of.
@MainActor
final class GitBranchesTests: XCTestCase {
    private func pull(_ more: [String: Any]) throws -> GitBranchPull {
        let base: [String: Any] = ["branch": "feat/x", "number": 42, "url": "https://github.com/a/b/pull/42",
                                   "title": "Two steps", "isDraft": false, "state": "OPEN", "others": [Int]()]
        return try XCTUnwrap(GitBranchPull(base.merging(more) { $1 }))
    }

    func testAPullRequestSaysHowItStands() throws {
        XCTAssertEqual(try pull([:]).spoken, "Open pull request #42: Two steps")
        XCTAssertEqual(try pull(["isDraft": true]).stateLabel, "Draft")
        XCTAssertEqual(try pull(["isDraft": true, "state": "CLOSED"]).stateLabel, "Closed")
        XCTAssertEqual(try pull(["state": "MERGED", "others": [31, 7]]).spoken,
                       "Merged pull request #42: Two steps (also #31, #7)")
        XCTAssertEqual(try pull(["url": "https://gitlab.com/a/b/-/merge_requests/42", "others": [9]]).spoken,
                       "Open merge request !42: Two steps (also !9)")
        XCTAssertNil(GitBranchPull(["number": 1]))
    }

    func testAFailedReadKeepsThePullsShown() throws {
        let store = GitReviewStore()
        store.applyBranchPulls("web", [try pull([:]), try pull(["number": 31])])
        store.applyBranchPulls("web", nil)
        XCTAssertEqual(store.branchPulls["web"]?["feat/x"]?.number, 42)
    }

    private func project(_ statuses: [(key: String, value: String)]) -> Project {
        Project(["name": "web", "statusEntries": statuses.map { ["key": $0.key, "value": $0.value] }])
    }

    func testASwitchAsksWhileAgentsWork() {
        let main = GitBranch(name: "main", remote: "")
        XCTAssertNil(BusySwitch(main, in: project([])))
        XCTAssertNil(BusySwitch(main, in: project([("claude_code_1", "Done")])))
        let one = BusySwitch(main, in: project([("claude_code_1", "Running"), ("claude_code_2", "Waiting")]))
        XCTAssertEqual(one?.title, "Switch while Claude Code is working?")
        XCTAssertEqual(one?.message, "The files here become those of main, and its next edits land there.")
        let two = BusySwitch(main, in: project([("claude_code_1", "Running"), ("codex_2", "Running")]))
        XCTAssertEqual(two?.title, "Switch while Claude Code and Codex are working?")
        XCTAssertEqual(two?.message, "The files here become those of main, and their next edits land there.")
    }

    func testAPullRequestsTextIsKeptForItsBranch() throws {
        let defaults = try XCTUnwrap(UserDefaults(suiteName: "prDraftsTests"))
        defer { defaults.removePersistentDomain(forName: "prDraftsTests") }
        let drafts = PrDrafts(defaults)
        let (x, y) = (PrDrafts.place(mac: nil, project: "web", branch: "feat/x"),
                      PrDrafts.place(mac: nil, project: "web", branch: "feat/y"))
        let now = Date(timeIntervalSince1970: 1_800_000_000)
        drafts.save(x, title: "Two steps", body: "", now: now)
        XCTAssertNil(drafts.draft(y, now: now))
        // Showing it again isn't writing it.
        drafts.save(x, title: "Two steps", body: "", now: now + 60)
        XCTAssertEqual(PrDrafts(defaults).draft(x, now: now + 60)?.savedAt, now)
        XCTAssertNil(drafts.draft(x, now: now + 15 * 86_400))
        drafts.save(x, title: " ", body: "\n", now: now + 120)
        XCTAssertNil(drafts.draft(x, now: now + 120))
    }

    func testABranchIsReadyForAPullRequestOncePushed() {
        func ready(_ more: [String: Any], known: Bool = true) -> Bool {
            let base: [String: Any] = ["isRepo": true, "branch": "feat/x", "defaultBranch": "main", "ghCli": true,
                                       "hasUpstream": true, "ahead": 0, "ownCommits": 2]
            return GitNextStep.readyForPr(checks: nil, known: known, snapshot: GitSnapshot(base.merging(more) { $1 }))
        }
        XCTAssertTrue(ready([:]))
        XCTAssertFalse(ready([:], known: false))
        XCTAssertFalse(ready(["ahead": 1]))
        XCTAssertFalse(ready(["ownCommits": 0]))
        XCTAssertFalse(ready(["branch": "main"]))
        XCTAssertFalse(ready(["hasUpstream": false]))
        XCTAssertFalse(ready(["ghCli": false]))
    }

    func testAnAnswerToAnEarlierSearchIsDropped() {
        let store = GitHistoryStore()
        store.search("web", " cart ")
        store.search("web", "cart badge")
        store.applySearch("web", query: "cart", page: HistoryPage(["commits": [["hash": "a1"]], "hasMore": false]), error: nil)
        XCTAssertEqual(store.searches["web"]?.searching, true)
        XCTAssertNil(store.searches["web"]?.commits)
        store.applySearch("web", query: "cart badge",
                          page: HistoryPage(["commits": [["hash": "a1"]], "hasMore": false]), error: nil)
        XCTAssertEqual(store.searches["web"]?.count, "1 commit")
        store.search("web", "  ")
        XCTAssertNil(store.searches["web"])
    }
}
