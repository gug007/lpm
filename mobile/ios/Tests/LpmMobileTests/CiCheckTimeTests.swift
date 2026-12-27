import XCTest
@testable import LpmMobile

/// How a check's time reads in the CI sheet, what a push offers next, and what
/// Discard names before it throws files away.
final class CiCheckTimeTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_798_106_480)
    private let started = "2026-12-24T10:00:00Z"

    private func check(_ state: String, _ more: [String: Any] = [:]) throws -> CiCheck {
        let base: [String: Any] = ["name": "test", "workflow": "CI", "state": state,
                                   "url": "https://github.com/o/r/actions/runs/7/job/1"]
        return try XCTUnwrap(CiCheck(base.merging(more) { $1 }))
    }

    func testARunningCheckSaysHowLongAgainstTheUsual() throws {
        let running = try check("pending", ["startedAt": started, "usualSeconds": 118])
        XCTAssertEqual(running.detail(now: now), "1m 20s, usually 2m")
        XCTAssertEqual(try XCTUnwrap(running.time.progress(running.state, now: now)), 80.0 / 118, accuracy: 0.001)
        XCTAssertEqual(try check("pending", ["startedAt": started]).detail(now: now), "1m 20s")
        XCTAssertEqual(try check("pending").detail(now: now), "Waiting")
    }

    func testACheckPastItsUsualTimeNeverLooksFinished() throws {
        let late = try check("pending", ["startedAt": started, "usualSeconds": 20])
        XCTAssertEqual(late.detail(now: now), "1m 20s, usually 20s")
        XCTAssertEqual(late.time.progress(late.state, now: now), 0.95)
    }

    func testAFinishedCheckSaysHowLongItTook() throws {
        // GitLab's times carry fractions and an offset.
        let times = ["startedAt": "2026-12-24T12:00:00.250+02:00", "completedAt": "2026-12-24T10:00:22.900Z"]
        XCTAssertEqual(try check("pass", times).detail(now: now), "Passed in 22s")
        XCTAssertEqual(try check("fail", times).detail(now: now), "Failed after 22s")
        XCTAssertEqual(try check("pass", times.merging(["commit": "fcb454f"]) { $1 }).detail(now: now),
                       "Passed in 22s · on fcb454f")
        XCTAssertEqual(try check("skipped").detail(now: now), "Skipped")
        XCTAssertEqual(try check("pass").detail(now: now), "")
    }

    func testTheHeadingCountsWhatPassed() throws {
        let test: [String: Any] = ["name": "test", "workflow": "CI", "state": "fail", "url": ""]
        let vercel: [String: Any] = ["name": "Vercel", "workflow": "", "state": "pass", "url": ""]
        let deploy: [String: Any] = ["name": "deploy", "workflow": "Deploy", "state": "pass", "url": ""]
        let checks = try XCTUnwrap(reply(pr: true, checks: [test, vercel]))
        XCTAssertEqual(checks.passedLabel, "1 of 2 passed")
        XCTAssertFalse(checks.manyWorkflows)
        XCTAssertTrue(try XCTUnwrap(reply(pr: true, checks: [test, deploy])).manyWorkflows)
        XCTAssertEqual(try XCTUnwrap(reply(pr: true, checks: [vercel])).passedLabel, "All passed")
    }

    private func reply(pr: Bool, checks: [[String: Any]]) -> GitChecks? {
        let body: [String: Any] = pr
            ? ["pr": ["number": 7, "url": "u", "title": "T", "checks": checks]]
            : ["commit": ["sha": "abc1234def", "title": "T", "url": "u", "checks": checks]]
        return GitChecks(["branch": "feat/x"].merging(body) { $1 })
    }

    private func snapshot(_ branch: String) -> GitSnapshot {
        GitSnapshot(["isRepo": true, "branch": branch, "defaultBranch": "main", "ghCli": true])
    }

    func testAPushOffersWhatComesNext() {
        let checks: [[String: Any]] = [["name": "test", "workflow": "CI", "state": "pending", "url": ""]]
        let feature = snapshot("feat/x")
        XCTAssertEqual(GitNextStep.afterPush(checks: reply(pr: true, checks: checks), known: true, snapshot: feature), .checks)
        XCTAssertEqual(GitNextStep.afterPush(checks: nil, known: true, snapshot: feature), .createPr)
        XCTAssertNil(GitNextStep.afterPush(checks: nil, known: false, snapshot: feature))
        XCTAssertNil(GitNextStep.afterPush(checks: nil, known: true, snapshot: snapshot("main")))
        XCTAssertEqual(GitNextStep.afterPush(checks: reply(pr: false, checks: checks), known: true, snapshot: snapshot("main")),
                       .checks)
    }

    private func discard(_ files: [(path: String, status: String)]) -> DiscardPrompt {
        DiscardPrompt(files: files.map { GitFile(["path": $0.path, "status": $0.status]) }, project: "storefront")
    }

    func testDiscardNamesTheFilesAndTheProject() {
        let undo = "lpm keeps a copy on the Mac for 7 days, so you can undo it."
        let two = discard([("src/Checkout.tsx", "modified"), ("notes.md", "modified")])
        XCTAssertEqual(two.title, "Discard changes to 2 files in storefront?")
        XCTAssertEqual(two.confirm, "Discard 2 files")
        XCTAssertEqual(two.message, "Checkout.tsx\nnotes.md\n\n\(undo)")
        XCTAssertEqual(discard((1...8).map { ("f\($0).ts", "modified") }).message,
                       "f1.ts\nf2.ts\nf3.ts\nf4.ts\nf5.ts\nf6.ts\nand 2 more\n\n\(undo)")
        XCTAssertEqual(discard([]).title, "Discard all changes in storefront?")
    }

    func testDiscardSaysWhichFilesItDeletes() {
        func deletes(_ statuses: String...) -> String {
            let message = discard(statuses.enumerated().map { ("f\($0.offset).ts", $0.element) }).message
            return message.components(separatedBy: "\n\n")[1].components(separatedBy: "lpm keeps")[0]
        }
        XCTAssertEqual(deletes("modified", "renamed"), "")
        XCTAssertEqual(deletes("modified", "untracked", "modified"), "1 of them is new and will be deleted. ")
        XCTAssertEqual(deletes("modified", "untracked", "added"), "2 of them are new and will be deleted. ")
        XCTAssertEqual(deletes("untracked"), "It is new and will be deleted. ")
        XCTAssertEqual(deletes("untracked", "added"), "Both are new and will be deleted. ")
        XCTAssertEqual(deletes("untracked", "added", "added"), "All 3 are new and will be deleted. ")
    }
}
