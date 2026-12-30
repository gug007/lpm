import XCTest
@testable import LpmMobile

/// The Stats screen's projects, as the desktop's `projectsPanelRows.test.ts` has them.
final class StatsProjectsTests: XCTestCase {
    private let copies = ["atlas-fix": "atlas", "atlas-dark": "atlas"]

    private func used(_ key: String, _ total: Int, sessions: Int = 1) -> UsageBreakdown {
        UsageBreakdown(["key": key, "label": key, "sessions": sessions, "tokens": ["totalTokens": total]])
    }

    func testACopysUsageIsPartOfItsProject() {
        let rows = UsageProjects.rows([used("river", 50), used("atlas", 40, sessions: 2), used("atlas-fix", 20),
                                       used("atlas-dark", 30)], copies: copies)
        XCTAssertEqual(rows.map(\.key), ["atlas", "river"])
        XCTAssertEqual(rows[0].tokens, 90)
        XCTAssertEqual(rows[0].sessionsText, "4 sessions")
        XCTAssertEqual(rows[0].copiesText, "+ 2 copies")
        XCTAssertEqual(rows[0].copies.map(\.key), ["atlas-dark", "atlas-fix"])
        XCTAssertTrue(rows[1].copies.isEmpty)
    }

    func testACopyStandsUnderAProjectThatDidNothingItself() {
        let rows = UsageProjects.rows([used("atlas", 0), used("atlas-fix", 20)], copies: copies)
        XCTAssertEqual(rows.map(\.key), ["atlas"])
        XCTAssertEqual(rows[0].copiesText, "+ 1 copy")
    }

    func testRemovedProjectsShareTheLastRow() {
        let rows = UsageProjects.rows([used("Removed projects/old-api", 90), used("river", 10),
                                       used("Removed projects/landing", 5)], copies: [:])
        XCTAssertEqual(rows.map(\.key), ["river", UsageProjects.removed])
        XCTAssertEqual(rows[1].tokens, 95)
        XCTAssertEqual(rows[1].copies.map(\.label), ["old-api", "landing"])
        XCTAssertEqual(UsageProjects.removedName("Removed projects/old-api"), "old-api")
        XCTAssertNil(UsageProjects.removedName("river"))
    }

    func testACopyIsNoProjectOfItsOwnButEachRemovedOneIs() {
        let projects = [used("atlas", 1), used("atlas-fix", 1), used("Removed projects/a", 1), used("Removed projects/b", 1)]
        XCTAssertEqual(UsageProjects.count(projects, copies: copies), 3)
    }

    func testASessionIsPricedByEachOfItsModels() {
        let million: [String: Any] = ["inputTokens": 1_000_000, "totalTokens": 1_000_000]
        func session(_ model: String, _ models: [String]) -> UsageSession {
            UsageSession(["provider": "claude", "model": model, "tokens": million,
                          "models": models.map { ["provider": "claude", "model": $0, "tokens": million] }])
        }
        XCTAssertEqual(estimateSessionCost(session("Multiple models", ["claude-opus-4-8", "claude-haiku-4-5"])) ?? 0, 6, accuracy: 0.001)
        XCTAssertEqual(estimateSessionCost(session("claude-haiku-4-5", [])) ?? 0, 1, accuracy: 0.001)
        XCTAssertNil(estimateSessionCost(session("Multiple models", [])))
        XCTAssertNil(estimateSessionCost(session("glm-4.6", ["glm-4.6"])))
        XCTAssertEqual(formatPrice(0.002), "<$0.01")
        XCTAssertEqual(formatPrice(0), "$0")
    }
}
