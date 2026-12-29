import XCTest
@testable import LpmMobile

final class AccountNamesTests: XCTestCase {
    private func claude(main: String? = nil, _ switching: [String: Any] = [:]) -> ClaudeAccounts {
        var login: [String: Any] = ["id": "default", "signedIn": true]
        login["label"] = main
        return ClaudeAccounts([
            "accounts": [login, ["id": "work", "label": "Work", "signedIn": true]],
            "switching": switching,
        ])
    }

    private func active(current: String, paused: String? = nil) -> [String: Any] {
        var o: [String: Any] = [
            "enabled": true, "active": true,
            "pools": [["project": NSNull(), "members": ["default", "work"], "current": current]],
        ]
        o["paused"] = paused
        return o
    }

    func testTheMainLoginGoesByItsNameOnceItHasOne() {
        XCTAssertEqual(claude().label(""), "Main login")
        XCTAssertEqual(claude(main: "Personal").label(""), "Personal")
        XCTAssertEqual(claude(main: "Personal").accounts.first?.label, "Personal")
        let codex = CodexAccounts(["accounts": [["id": "default", "label": "Studio"]]])
        XCTAssertEqual(codex.label(""), "Studio")
        XCTAssertEqual(CodexAccounts(["accounts": [["id": "default"]]]).label("default"), "Main login")
    }

    func testSameAsSettingsSaysWhatItMeansNow() {
        XCTAssertEqual(claude(main: "Personal").settingsNow, "Switching is off, so Personal")
        XCTAssertEqual(claude(active(current: "default")).settingsNow, "Main login, then Work")
        XCTAssertEqual(claude(active(current: "work")).settingsNow, "Main login, then Work · now Work")
        XCTAssertEqual(claude(active(current: "work", paused: "hold")).settingsNow, "Switching is paused, so Work")
        XCTAssertEqual(claude().describe(ClaudeOwnChoice()), "Same as Settings")
    }

    func testAUsageCardIsTitledByTheToolOnlyWhileTheMainLoginIsAlone() {
        let snapshot = LimitsSnapshot(["claudeEnabled": true, "limits": [
            "claude:default": ["provider": "claude", "accountId": "default", "updatedAt": 1],
        ]])
        let title = { (accounts: [ClaudeAccountInfo]) in claudeCards(snapshot, accounts: accounts).first?.title }
        XCTAssertEqual(title(Array(claude().accounts.prefix(1))), "Claude")
        XCTAssertEqual(title(claude().accounts), "Main login")
        XCTAssertEqual(title(claude(main: "Personal").accounts), "Personal")
    }
}
