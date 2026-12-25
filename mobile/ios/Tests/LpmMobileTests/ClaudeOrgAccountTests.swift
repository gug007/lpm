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

    func testAnOrganizationsAccountIsAllowedOnAMacThatTakesTheAnswer() throws {
        let a = accounts()
        let work = try XCTUnwrap(a.account("work")), out = try XCTUnwrap(a.account("out"))
        XCTAssertNil(a.blocked(work, canAllow: true))
        XCTAssertTrue(a.needsAllowing(work))
        XCTAssertEqual(a.blocked(work, canAllow: false), "Allow it in lpm on your Mac first")
        XCTAssertNil(accounts(allowed: ["work"]).blocked(work, canAllow: false))
        XCTAssertFalse(accounts(allowed: ["work"]).needsAllowing(work))
        XCTAssertEqual(a.blocked(out, canAllow: true), "Sign in on your Mac first")
        XCTAssertFalse(a.needsAllowing(out))
        XCTAssertEqual(work.allowDetail, "Can be billed to its organization")
        XCTAssertEqual(ClaudeAccountInfo(["id": "work", "email": "me@work.example"]).allowDetail,
                       "me@work.example\nCan be billed to its organization")
    }

    func testAskedAboutAreTheUnconfirmedAndThoseTheAnswerAllows() {
        let a = ClaudeAccounts([
            "accounts": [
                ["id": "default", "signedIn": true, "plan": "max", "confirmed": true],
                ["id": "side", "label": "Side", "signedIn": true, "plan": "pro"],
                ["id": "work", "label": "Work", "signedIn": true, "plan": "team", "confirmed": true],
                ["id": "out", "label": "Old", "signedIn": false],
            ],
        ])
        let all = ["default", "side", "work", "out", "gone"]
        XCTAssertEqual(a.toConfirm(all, canAllow: true).map(\.id), ["side", "work"])
        XCTAssertEqual(a.toConfirm(all, canAllow: false).map(\.id), ["side"])
    }

    func testTheQuestionSaysWhoCanBeBilled() throws {
        let a = accounts()
        let side = try XCTUnwrap(a.account("side")), work = try XCTUnwrap(a.account("work"))
        let project = project(["name": "web"])
        let note = "Not a personal plan. Its use counts against, and can be billed to, its organization."
        let both = ClaudeConsentRequest(project: project, ids: ["side", "work"], accounts: [side, work], allow: ["work"])
        XCTAssertTrue(both.message.hasPrefix("Side\nWork\n\(note)\n\nNew Claude sessions"), both.message)
        XCTAssertFalse(ClaudeConsentRequest(project: project, ids: ["side"], accounts: [side]).message.contains(note))
    }

    func testAllowTravelsWithConfirm() throws {
        func frame(_ allow: [String]) throws -> [String: Any] {
            let text = Wire.setClaudeAccount(project: "web", choice: .list(["work"]), confirm: ["work"], allow: allow)
            return try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
        }
        XCTAssertEqual(try frame(["work"])["allow"] as? [String], ["work"])
        XCTAssertEqual(try frame(["work"])["confirm"] as? [String], ["work"])
        XCTAssertNil(try frame([])["allow"])
    }

    func testTheDemoMacAllowsOnlyWhatIsConfirmed() {
        let server = DemoServer()
        func send(confirm: [String], allow: [String]) {
            server.receive(Wire.setClaudeAccount(project: "storefront", choice: .list(["client"]), confirm: confirm, allow: allow))
        }
        send(confirm: [], allow: ["client"])
        XCTAssertEqual(server.world.claude.allowed, [])
        send(confirm: ["client"], allow: ["client"])
        send(confirm: ["client"], allow: ["client"])
        XCTAssertEqual(server.world.claude.allowed, ["client"])
        XCTAssertTrue(server.world.claude.confirmed.contains("client"))
    }
}
