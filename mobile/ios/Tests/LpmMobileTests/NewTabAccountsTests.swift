import XCTest
@testable import LpmMobile

/// The account a new tab starts on.
final class NewTabAccountsTests: XCTestCase {
    private let accounts = NewTabAccounts(tool: "claude", own: "work", choices: [
        .init(id: "default", label: "Main login", detail: nil, limit: nil, signedIn: true),
        .init(id: "work", label: "Work", detail: nil, limit: nil, signedIn: true),
        .init(id: "side", label: "Side", detail: "Not signed in", limit: nil, signedIn: false),
    ])

    func testNothingPickedIsTheProjectsOwn() {
        XCTAssertEqual(accounts.current(nil), "work")
        XCTAssertNil(accounts.launch(nil))
        XCTAssertNil(accounts.launch(SessionAccount(tool: "claude", id: "work")))
    }

    func testAPickIsForThisAgentWhileTheAccountIsThere() {
        XCTAssertEqual(accounts.launch(SessionAccount(tool: "claude", id: "default")),
                       SessionAccount(tool: "claude", id: "default"))
        XCTAssertNil(accounts.launch(SessionAccount(tool: "codex", id: "default")))
        XCTAssertNil(accounts.launch(SessionAccount(tool: "claude", id: "side")))
        XCTAssertNil(accounts.launch(SessionAccount(tool: "claude", id: "gone")))
    }

    func testTheMacIsToldOnlyOfAPick() {
        XCTAssertFalse(Wire.newTerminal(project: "shop", launch: AgentLaunch(agent: "claude")).contains("account"))
        XCTAssertTrue(Wire.newTerminal(project: "shop", launch: AgentLaunch(agent: "claude", account: "work"))
            .contains("\"account\":\"work\""))
        let run = Wire.runAction(project: "shop", action: "review", account: SessionAccount(tool: "codex", id: "team"))
        XCTAssertTrue(run.contains("\"agent\":\"codex\""))
        XCTAssertTrue(run.contains("\"account\":\"team\""))
        XCTAssertFalse(Wire.runAction(project: "shop", action: "review").contains("account"))
    }
}
