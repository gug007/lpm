import XCTest
@testable import LpmMobile

final class WorktreeStartTests: XCTestCase {
    private func branch(_ name: String, remote: String = "", behind: Int = 0) -> GitBranch {
        GitBranch(["name": name, "remote": remote, "behind": behind, "committerDate": 1_792_000_000])
    }

    private func start(on branch: String, detached: Bool = false, behind: Int = 0,
                       _ branches: [GitBranch]) -> WorktreeStart {
        WorktreeStart(GitSnapshot(["branch": branch, "detached": detached, "behind": behind,
                                   "defaultBranch": "main"]), branches: branches)
    }

    func testItLeadsWithTheBranchYoureOnAndTheDefaultOneAndOffersOriginsWhereItIsAhead() {
        let listed = [branch("fix/cart"), branch("theirs", remote: "origin"), branch("main", behind: 3), branch("feat/billing")]
        let choices = start(on: "feat/billing", listed).choices
        XCTAssertEqual(choices.map(\.id), ["feat/billing", "main", "origin/main", "fix/cart", "origin/theirs"])
        let both = [branch("main", behind: 3), branch("main", remote: "origin")]
        XCTAssertEqual(start(on: "main", both).choices.map(\.id), ["main", "origin/main"])
    }

    func testTheBranchYoureOnIsNothingPicked() {
        let on = start(on: "main", [branch("main")])
        XCTAssertNil(on.from(branch("main")))
        XCTAssertEqual(on.from(branch("main", remote: "origin"))?.id, "origin/main")
        XCTAssertTrue(on.isPicked(branch("main"), from: nil))
        XCTAssertFalse(on.isPicked(branch("main"), from: branch("main", remote: "origin")))
        XCTAssertEqual(start(on: "main", detached: true, [branch("main")]).from(branch("main"))?.id, "main")
    }

    func testItSaysWhatComesAlongFromWhereTheProjectIs() {
        let main = [branch("main")]
        XCTAssertEqual(start(on: "main", []).said( nil),
                       "Nothing is committed here yet, and a worktree needs a commit to start from.")
        XCTAssertEqual(start(on: "main", main).said( nil), "The branch you're on.")
        XCTAssertEqual(start(on: "main", behind: 2, main).said( nil), "The branch you're on, 2 behind origin.")
        XCTAssertEqual(start(on: "feat/billing", main + [branch("feat/billing")]).said( nil),
                       "The branch you're on, so its commits come along. Pick main for separate work.")
        XCTAssertEqual(start(on: "4f1c2ab", detached: true, main).said( nil),
                       "The commit you're on, which is on no branch. Pick main for separate work.")
    }

    func testItSaysWhereAPickedBranchStartsIt() {
        let on = start(on: "feat/billing", [branch("main")])
        XCTAssertEqual(on.said( branch("main")), "Starts from main's last commit, not from feat/billing.")
        XCTAssertEqual(on.said( branch("main", behind: 3)),
                       "Starts from main's last commit here, 3 behind origin/main.")
        XCTAssertEqual(start(on: "4f1c2ab", detached: true, [branch("main")]).said( branch("main", remote: "origin")),
                       "Starts from the last commit fetched from origin, not from the commit you're on.")
    }

    func testABranchsDateIsReadAsTheMacSendsIt() {
        XCTAssertEqual(branch("main").committerDate, "1792000000")
    }

    func testOriginsBranchIsOfferedWhereTheOnePickedIsBehindIt() {
        let main = branch("main", behind: 1)
        let on = start(on: "main", behind: 1, [main])
        let line = on.line(from: nil)
        XCTAssertEqual(line.behind, "1 behind origin")
        XCTAssertEqual(line.latest?.id, "origin/main")
        XCTAssertNil(on.line(from: line.latest).latest)
        let feat = branch("feat/billing", behind: 2)
        XCTAssertEqual(start(on: "feat/billing", [feat, main]).line(from: main).latest?.id, "origin/main")
        XCTAssertEqual(start(on: "feat/billing", [feat, main]).said(nil),
                       "The branch you're on, 2 behind origin, so its commits come along. Pick main for separate work.")
        XCTAssertNil(start(on: "main", behind: 2, [branch("main")]).line(from: nil).latest)
    }
}

private extension WorktreeStart {
    func said(_ from: GitBranch?) -> String {
        let line = line(from: from)
        return line.text + line.behind + line.rest
    }
}
