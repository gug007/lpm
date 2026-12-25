import XCTest
@testable import LpmMobile

/// The Stats screen's list of models, as the desktop's `modelRows.test.ts` has it.
final class StatsModelRowsTests: XCTestCase {
    private func used(_ key: String, _ total: Int, provider: String = "claude", fast: Bool = false) -> UsageBreakdown {
        UsageBreakdown(["key": key, "label": key, "sessions": 1, "provider": provider, "fast": fast,
                        "tokens": ["inputTokens": total, "totalTokens": total]])
    }

    func testModelsAreNamedAsPeopleKnowThem() {
        let names = [
            "claude-fable-5-2": "Fable 5.2",
            "claude-haiku-4-5-20251001": "Haiku 4.5",
            "claude-opus-4@20250514": "Opus 4",
            "claude-3-5-sonnet-20241022": "Sonnet 3.5",
            "claude-3-opus-20240229": "Opus 3",
            "gpt-5.6-sol": "GPT-5.6 Sol",
            "gpt-5.4-mini": "GPT-5.4 Mini",
            "gpt-5-2025-08-07": "GPT-5",
            "gpt-5.1-codex-max": "GPT-5.1 Codex Max",
        ]
        for (id, name) in names { XCTAssertEqual(usageModelName(id), name) }
    }

    func testAnUnreadableIdStaysAsItIs() {
        for id in ["glm-4.6", "o3", "Unknown model", "Multiple models"] {
            XCTAssertEqual(usageModelName(id), id)
        }
    }

    func testAModelsDatedAndFastUsageAddUpEachAtItsOwnPrice() {
        let models = [
            used("claude-haiku-4-5-20251001", 1_000_000),
            used("claude-haiku-4-5", 2_000_000),
            used("claude-haiku-4-5", 1_000_000, fast: true),
        ]
        let rows = usageModelRows(models)
        XCTAssertEqual(rows.map(\.name), ["Haiku 4.5"])
        XCTAssertEqual(rows[0].tokens, 4_000_000)
        XCTAssertEqual(rows[0].share, 1)
        XCTAssertEqual(rows[0].cost ?? 0, estimateTotalCost(models), accuracy: 1e-9)
    }

    func testTheModelThatCostTheMostComesFirst() {
        let rows = usageModelRows([
            used("claude-haiku-4-5", 6_000_000),
            used("claude-fable-5", 3_000_000),
            used("gpt-5.6-sol", 1_000_000, provider: "codex"),
        ])
        XCTAssertEqual(rows.map(\.name), ["Fable 5", "Haiku 4.5", "GPT-5.6 Sol"])
        XCTAssertEqual(rows.map(\.share), [0.3, 0.6, 0.1])
        XCTAssertEqual(rows.map(\.shareText), ["30%", "60%", "10%"])
    }

    func testAModelWithoutAPriceSaysSo() {
        let rows = usageModelRows([used("glm-4.6", 10_000_000), used("claude-haiku-4-5", 1_000)])
        XCTAssertEqual(rows.map(\.costText), ["No known price", "<$0.01"])
        XCTAssertEqual(rows.map(\.shareText), ["100%", "<1%"])
    }

    func testAModelThatUsedNothingIsLeftOut() {
        XCTAssertEqual(usageModelRows([used("claude-fable-5", 0)]), [])
    }
}
