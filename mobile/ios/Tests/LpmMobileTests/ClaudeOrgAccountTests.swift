import XCTest
@testable import LpmMobile

final class ClaudeOrgAccountTests: XCTestCase {
    private func accounts(allowed: [String] = [], extra: [String: Any] = [:]) -> ClaudeAccounts {
        ClaudeAccounts([
            "accounts": [
                ["id": "default", "signedIn": true, "plan": "max"],
                ["id": "side", "label": "Side", "signedIn": true, "plan": "pro", "sameAs": "default"],
                ["id": "work", "label": "Work", "signedIn": true, "plan": "team"],
                ["id": "out", "label": "Old", "signedIn": false],
            ],
            "switching": ["allowed": allowed],
        ].merging(extra) { _, new in new })
    }

    private func project(_ o: [String: Any]) -> Project { Project(o) }

    func testOnlyAnOrganizationsAccountIsAskedAbout() {
        let web = project(["name": "web"])
        XCTAssertTrue(accounts().asksFirst("work", project: web, parent: nil))
        for id in ["side", "default", "out", "gone"] {
            XCTAssertFalse(accounts().asksFirst(id, project: web, parent: nil), id)
        }
    }

    func testOneInUseAllowedOrWithTheSettingOffIsNotAskedAbout() {
        let web = project(["name": "web"])
        let pinned = project(["name": "web", "claudeAccount": "work"])
        XCTAssertFalse(accounts().asksFirst("work", project: pinned, parent: nil))
        XCTAssertFalse(accounts().asksFirst("work", project: project(["name": "web-1", "parentName": "web"]), parent: pinned))
        XCTAssertFalse(accounts(allowed: ["work"]).asksFirst("work", project: web, parent: nil))
        XCTAssertFalse(accounts(extra: ["askOrgAccount": false]).asksFirst("work", project: web, parent: nil))
    }

    func testARowNamesTheLoginItSharesBeforeItsUsage() throws {
        let a = accounts()
        let side = try XCTUnwrap(a.account("side")), work = try XCTUnwrap(a.account("work"))
        XCTAssertEqual(a.detail(side, usage: nil), "Same login as Main login")
        XCTAssertEqual(a.detail(side, usage: "7d 41%"), "Same login as Main login · 7d 41%")
        XCTAssertEqual(a.detail(work, usage: "7d 41%"), "7d 41%")
        XCTAssertNil(a.detail(work, usage: nil))
        XCTAssertEqual(a.detail(try XCTUnwrap(a.account("out")), usage: "7d 41%"), "Not signed in")
    }
}
