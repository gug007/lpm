import XCTest
@testable import LpmMobile

/// Which usage rows show and which fold into "4 more accounts".
final class UsageRowFoldTests: XCTestCase {
    private let now = 1_792_065_600_000.0
    private let accounts = ["default", "work", "personal", "client", "laptop"]

    private func rows(_ used: [String: Double], codex: Double? = nil, accounts ids: [String]? = nil) -> [UsageRow] {
        func reading(_ provider: String, _ account: String?, _ percent: Double) -> [String: Any] {
            var entry: [String: Any] = ["provider": provider, "updatedAt": Int(now),
                                        "weekly": ["usedPercent": percent, "resetsAt": Int(now / 1000) + 86_400]]
            entry["accountId"] = account
            return entry
        }
        var limits: [String: Any] = [:]
        for (id, percent) in used { limits["claude:\(id)"] = reading("claude", id, percent) }
        if let codex { limits["codex"] = reading("codex", nil, codex) }
        let infos = (ids ?? accounts).map { id in
            ClaudeAccountInfo(["id": id, "label": id, "signedIn": true])
        }
        return usageRows(LimitsSnapshot(["limits": limits, "claudeEnabled": true]), today: nil,
                         accounts: infos, now: now, macNow: now)
    }

    private func fold(_ rows: [UsageRow], current: String = "default") -> ([String], [String]) {
        let fold = foldUsageRows(rows, current: current)
        return (fold.shown.map(\.id), fold.folded.map(\.id))
    }

    func testNearItsLimitComesFirstThenTheAccountInUse() {
        let (shown, folded) = fold(rows(["default": 27, "work": 11], codex: 96))
        XCTAssertEqual(shown, ["codex", "claude:default"])
        XCTAssertEqual(folded, ["claude:work", "claude:personal", "claude:client", "claude:laptop"])
    }

    func testAToolsOnlyAccountIsInUse() {
        let (shown, _) = fold(rows(["default": 27, "work": 11], codex: 12))
        XCTAssertEqual(shown, ["claude:default", "codex"])
    }

    func testAnAccountNearItsLimitShowsWithoutBeingInUse() {
        let (shown, folded) = fold(rows(["default": 27, "client": 90], codex: 12))
        XCTAssertEqual(shown, ["claude:client", "claude:default", "codex"])
        XCTAssertEqual(folded, ["claude:work", "claude:personal", "claude:laptop"])
    }

    func testAnotherAccountInUseTakesThePlace() {
        let (shown, folded) = fold(rows(["default": 27, "work": 11], codex: 96), current: "work")
        XCTAssertEqual(shown, ["codex", "claude:work"])
        XCTAssertEqual(folded, ["claude:personal", "claude:client", "claude:laptop", "claude:default"])
    }

    func testOneMoreAccountShowsInPlaceOfTheLine() {
        let (shown, folded) = fold(rows(["default": 27, "work": 11], codex: 12, accounts: ["default", "work"]))
        XCTAssertEqual(shown, ["claude:default", "codex", "claude:work"])
        XCTAssertEqual(folded, [])
    }

    func testEachCodexAccountIsARowAndTheProjectsOneIsInUse() {
        func reading(_ account: String?, _ percent: Double) -> [String: Any] {
            var entry: [String: Any] = ["provider": "codex", "updatedAt": Int(now),
                                        "weekly": ["usedPercent": percent, "resetsAt": Int(now / 1000) + 86_400]]
            entry["accountId"] = account
            return entry
        }
        let limits = ["codex": reading(nil, 40), "codex:team": reading("team", 70), "codex:gone": reading("gone", 5)]
        let accounts = CodexAccounts(["accounts": [
            ["id": "default", "signedIn": true],
            ["id": "team", "label": "Team", "signedIn": true, "email": "dev@example.com"],
            ["id": "side", "label": "Side", "signedIn": true],
        ]])
        let rows = usageRows(LimitsSnapshot(["limits": limits]), today: nil, accounts: [],
                             codexAccounts: accounts.accounts, now: now, macNow: now)
        XCTAssertEqual(rows.map(\.id), ["codex:team", "codex:side", "codex"])
        XCTAssertEqual(rows.map(\.label), ["Team", "Side", "Main login"])
        XCTAssertEqual(foldUsageRows(rows, current: "default", codexCurrent: "team").shown.map(\.id), ["codex:team"])
        XCTAssertEqual(codexCards(LimitsSnapshot(["limits": limits]), accounts: accounts).map(\.title), ["Main login", "Team"])
    }

    func testAProjectsCodexAccountFollowsItsParent() {
        let accounts = CodexAccounts(["accounts": [["id": "default"], ["id": "team", "label": "Team"]]])
        let parent = Project(["name": "api", "codexAccount": "team"])
        XCTAssertEqual(accounts.inUse(parent, parent: nil), "team")
        XCTAssertEqual(accounts.inUse(Project(["name": "api-1", "parentName": "api"]), parent: parent), "team")
        XCTAssertEqual(accounts.inUse(Project(["name": "api-1", "parentName": "api", "codexAccount": ""]), parent: parent), "default")
        XCTAssertEqual(accounts.inUse(Project(["name": "web", "codexAccount": "gone"]), parent: nil), "default")
        XCTAssertTrue(accounts.isRemoved("gone"))
        for id in ["team", "", nil] { XCTAssertFalse(accounts.isRemoved(id)) }
        XCTAssertNil(accounts.inUse(Project(["name": "ssh", "isRemote": true]), parent: nil))
    }

    func testNothingFoldsWithNoRowToShow() {
        let (shown, folded) = fold(rows(["work": 11]), current: "default")
        XCTAssertEqual(shown, ["claude:work", "claude:personal", "claude:client", "claude:laptop"])
        XCTAssertEqual(folded, [])
    }
}
