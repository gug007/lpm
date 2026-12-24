import XCTest
@testable import LpmMobile

/// What the Stats tiles say about the cache and the models.
final class StatsFormatTests: XCTestCase {
    func testTheCacheShareCountsWhatWasReadNotWhatWasWritten() {
        let tokens = UsageTokens(["inputTokens": 1000, "cachedInputTokens": 1000,
                                  "cacheCreationInputTokens": 170, "cacheReadInputTokens": 830])
        XCTAssertEqual(cacheShare(tokens), 0.83, accuracy: 1e-9)
        XCTAssertEqual(cacheShare(UsageTokens([:])), 0, accuracy: 1e-9)
    }

    func testAModelCountsOnceHoweverFastItRan() {
        let rows: [[String: Any]] = [
            ["key": "claude-opus-5-5", "provider": "claude"],
            ["key": "claude-opus-5-5", "provider": "claude", "fast": true],
            ["key": "gpt-6-astra", "provider": "codex"],
        ]
        XCTAssertEqual(distinctModelCount(rows.map(UsageBreakdown.init)), 2)
    }
}
