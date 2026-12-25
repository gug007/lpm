import XCTest
@testable import LpmMobile

final class RepoIssueTests: XCTestCase {
    private let listed = [
        RepoIssue(["number": 45, "title": "Cart badge keeps the old count", "labels": ["bug"],
                   "author": "priyan", "url": "https://github.com/a/b/issues/45", "branch": "45-cart-badge"])!,
        RepoIssue(["number": 38, "title": "Split checkout", "labels": ["checkout"], "author": "samlee"])!,
    ]

    func testTheListFindsEveryWordInTheNumberTitleLabelsOrWhoOpenedIt() {
        func found(_ query: String) -> [Int] { listed.filter { $0.found(by: query) }.map(\.number) }
        XCTAssertEqual(found("bug priyan"), [45])
        XCTAssertEqual(found("#38"), [38])
        XCTAssertEqual(found("  "), [45, 38])
        XCTAssertEqual(found("cart samlee"), [])
        XCTAssertEqual(found("CHECKOUT  split"), [38])
    }

    func testTheBylineIsTheLabelsAndWhoOpenedIt() {
        XCTAssertEqual(listed[0].byline, "bug · opened by priyan")
        XCTAssertEqual(listed[0].branch, "45-cart-badge")
        XCTAssertEqual(RepoIssue(["number": 1, "title": "x"])!.byline, "")
    }

    func testTheCountSaysAHundredOrMoreAsTheMacListsAtMostThat() {
        XCTAssertEqual(openIssuesCount(0), "None")
        XCTAssertEqual(openIssuesCount(12), "12 open")
        XCTAssertEqual(openIssuesCount(100), "100+ open")
    }

    func testAFailedListSaysWhyAndNamesItsRequest() {
        let failed = RepoIssuesReply(["t": "gitIssues", "project": "a", "ok": false, "reqId": "l1"])
        XCTAssertNil(failed.issues)
        XCTAssertEqual(failed.reqId, "l1")
        XCTAssertEqual(failed.error, "Couldn't read the issues.")
    }

    func testAReadIssueCarriesItsMentionAndItsPrompt() {
        let read = RepoIssueReply(["ok": true, "reqId": "r1",
                                   "issue": ["mention": "Issue #45:", "prompt": "Work on it"]])
        XCTAssertEqual(read.issue?.mention, "Issue #45:")
        XCTAssertEqual(read.issue?.prompt, "Work on it")
    }

    func testAStartAnswersWithTheProjectOrWhyNot() {
        let started = IssueStartReply(["ok": true, "reqId": "s1", "project": "storefront-2"])
        XCTAssertEqual(started.project, "storefront-2")
        XCTAssertNil(started.error)
        let refused = IssueStartReply(["ok": false, "reqId": "s2"])
        XCTAssertNil(refused.project)
        XCTAssertEqual(refused.error, "Couldn't start the agent.")
    }

    func testTheStartFrameSaysWhereAndWhetherItClosesTheIssue() throws {
        let request = IssueStartRequest(
            project: "a", issue: listed[0],
            launch: AgentLaunch(agent: "claude", model: "sonnet", effort: "high", prompt: "Fix it"),
            place: .here, closesIssue: false)
        let frame = try XCTUnwrap(
            JSONSerialization.jsonObject(with: Data(Wire.startFromIssue(request, reqId: "s1").utf8)) as? [String: Any])
        XCTAssertEqual(frame["t"] as? String, "startFromIssue")
        XCTAssertEqual(frame["number"] as? Int, 45)
        XCTAssertEqual(frame["where"] as? String, "here")
        XCTAssertEqual(frame["closeIssue"] as? Bool, false)
        XCTAssertEqual(frame["prompt"] as? String, "Fix it")
        XCTAssertEqual(frame["reqId"] as? String, "s1")
        XCTAssertEqual(frame["url"] as? String, "https://github.com/a/b/issues/45")
        XCTAssertNil(frame["from"])
    }

    func testTheStartFrameNamesTheBranchPickedAndLeavesOutALinkItDoesntHave() throws {
        let request = IssueStartRequest(
            project: "a", issue: listed[1],
            launch: AgentLaunch(agent: "claude", model: "", effort: "", prompt: "Fix it"),
            place: .worktree, closesIssue: true, from: GitBranch(name: "main", remote: "origin"))
        let frame = try XCTUnwrap(
            JSONSerialization.jsonObject(with: Data(Wire.startFromIssue(request, reqId: "s1").utf8)) as? [String: Any])
        XCTAssertEqual(frame["from"] as? String, "origin/main")
        XCTAssertNil(frame["url"])
    }
}
