import XCTest
@testable import LpmMobile

/// Which account's week a conversation's context card shows.
final class ConversationMeterTests: XCTestCase {
    private let snapshot = LimitsSnapshot([
        "claudeEnabled": true,
        "limits": [
            "codex": ["provider": "codex", "updatedAt": 200, "weekly": ["usedPercent": 10.0]],
            "codex:team": ["provider": "codex", "accountId": "team", "updatedAt": 100,
                           "weekly": ["usedPercent": 60.0]],
        ],
    ])

    private func week(_ account: String?) -> Double? {
        ConversationMeter(usage: ConversationUsage(used: 1, window: 2, left: 50), provider: "codex", codexAccount: account)
            .weeklyUsed(snapshot)
    }

    func testACodexTabShowsItsOwnAccountsWeek() {
        XCTAssertEqual(week("team"), 60)
        XCTAssertEqual(week("default"), 10)
    }

    func testAnAccountWithNoReadingShowsNoOthers() {
        XCTAssertNil(week("side"))
    }

    func testAnOlderMacsTabTakesTheFreshestReading() {
        XCTAssertEqual(week(nil), 10)
    }
}
