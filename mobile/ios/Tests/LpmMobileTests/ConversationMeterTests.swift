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
            "claude:default": ["provider": "claude", "updatedAt": 100, "weekly": ["usedPercent": 25.0]],
            "claude:work": ["provider": "claude", "accountId": "work", "updatedAt": 200,
                            "weekly": ["usedPercent": 90.0]],
        ],
    ])

    private func week(_ account: String?, _ provider: String = "codex") -> Double? {
        ConversationMeter(usage: ConversationUsage(used: 1, window: 2, left: 50), provider: provider, account: account)
            .weeklyUsed(snapshot)
    }

    func testACodexTabShowsItsOwnAccountsWeek() {
        XCTAssertEqual(week("team"), 60)
        XCTAssertEqual(week("default"), 10)
    }

    func testAClaudeTabShowsItsOwnAccountsWeek() {
        XCTAssertEqual(week("default", "claude"), 25)
        XCTAssertEqual(week("work", "claude"), 90)
    }

    func testAnAccountWithNoReadingShowsNoOthers() {
        XCTAssertNil(week("side"))
        XCTAssertNil(week("side", "claude"))
    }

    func testAnOlderMacsTabTakesTheFreshestReading() {
        XCTAssertEqual(week(nil), 10)
        XCTAssertEqual(week(nil, "claude"), 90)
    }
}
