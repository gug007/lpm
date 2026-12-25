import XCTest
@testable import LpmMobile

/// What the Stats tiles say about the cache.
final class StatsFormatTests: XCTestCase {
    func testTheCacheShareCountsWhatWasReadNotWhatWasWritten() {
        let tokens = UsageTokens(["inputTokens": 1000, "cachedInputTokens": 1000,
                                  "cacheCreationInputTokens": 170, "cacheReadInputTokens": 830])
        XCTAssertEqual(cacheShare(tokens), 0.83, accuracy: 1e-9)
        XCTAssertEqual(cacheShare(UsageTokens([:])), 0, accuracy: 1e-9)
    }
}
