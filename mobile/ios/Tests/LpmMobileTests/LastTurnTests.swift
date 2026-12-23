import XCTest
@testable import LpmMobile

@MainActor
final class LastTurnTests: XCTestCase {
    private func reply(_ head: String, running: Bool = false, files: [String] = ["a.ts"]) -> TurnFilesReply {
        TurnFilesReply(["project": "shop", "ok": true, "turn": [
            "base": "one", "head": head, "at": 1000.0, "agent": "claude", "running": running,
            "files": files.map { ["path": $0, "status": "modified", "staged": false] },
        ] as [String: Any]])
    }

    private func diff(_ head: String, _ text: String) -> TurnDiffsReply {
        TurnDiffsReply(["project": "shop", "ok": true, "base": "one", "head": head,
                        "files": [["path": "a.ts", "diff": text, "binary": false, "truncated": false]]])
    }

    func testTheHeadingNamesTheAgentAndWhen() {
        XCTAssertEqual(reply("two", running: true).turn?.heading, "Claude Code’s turn, still going")
        XCTAssertEqual(reply("two").turn?.heading.hasPrefix("Claude Code’s turn, "), true)
        XCTAssertNil(TurnFilesReply(["project": "shop", "ok": true, "turn": NSNull()]).turn)
        XCTAssertEqual(TurnFilesReply(["project": "shop", "ok": false, "error": "No."]).error, "No.")
    }

    func testEachReviewOfAProjectHasItsOwnKey() {
        XCTAssertEqual(Set(GitExtrasStore.reviewKeys("shop")).count, 3)
        for key in GitExtrasStore.reviewKeys("shop") {
            XCTAssertEqual(GitExtrasStore.reviewedProject(key), "shop")
        }
        XCTAssertNil(GitExtrasStore.turnProject(GitExtrasStore.branchKey("shop")))
        XCTAssertNil(GitExtrasStore.branchProject(GitExtrasStore.turnKey("shop")))
    }

    func testADiffOfACopyTheTurnMovedPastIsReadAgain() {
        let model = AppModel()
        let key = GitExtrasStore.turnKey("shop")
        model.gitExtras.applyTurnFiles(reply("two", running: true))
        model.gitExtras.applyTurnDiffs(diff("two", "@@ -1 +1 @@\n-a\n+b"))
        XCTAssertEqual(model.git.diffs[model.git.diffKey(key, "a.ts")]?.diff, "@@ -1 +1 @@\n-a\n+b")

        model.gitExtras.applyTurnFiles(reply("three", running: true))
        model.gitExtras.applyTurnDiffs(diff("two", "@@ -1 +1 @@\n-a\n+old"))
        XCTAssertEqual(model.git.diffs[model.git.diffKey(key, "a.ts")]?.diff, "@@ -1 +1 @@\n-a\n+b")
        XCTAssertTrue(model.git.diffLoading.contains(model.git.diffKey(key, "a.ts")))

        model.gitExtras.applyTurnFiles(reply("four", files: ["b.ts"]))
        XCTAssertNil(model.git.diffs[model.git.diffKey(key, "a.ts")])
    }

    func testATurnsPictureIsReadFromItsOwnCopies() {
        let picture = ChangedPicture(project: "shop", path: "logo.png", status: "modified", oldPath: nil,
                                     review: .turn(base: "one", head: "two"))
        let wire = picture?.wire(.old)
        XCTAssertEqual(wire?["from"] as? String, "turn")
        XCTAssertEqual(wire?["base"] as? String, "one")
        XCTAssertEqual(wire?["head"] as? String, "two")
    }
}
