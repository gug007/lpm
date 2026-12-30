import XCTest
@testable import LpmMobile

/// Where a session's work stands on its row, and an edit an agent saved over.
@MainActor
final class MemoryStageTests: XCTestCase {
    func testARowTakesTheStageTheMacSends() {
        let next = MemorySession(["name": "a", "stage": ["next": true, "text": "Wire the picker"]]).stage
        XCTAssertEqual(next?.next, true)
        XCTAssertEqual(next?.text, "Wire the picker")
        XCTAssertNil(MemorySession(["name": "a", "stage": NSNull()]).stage)
        XCTAssertNil(MemorySession(["name": "a"]).stage)
        XCTAssertNil(MemorySession(["name": "a", "stage": ["next": true, "text": ""]]).stage)
    }

    func testTheDemoReadsItAsTheMacDoes() {
        let entries = "## Timeline\n\n### 2026-12-25 — codex\n- Next: upgrades\n\n### 2026-12-26 — claude\n"
        let next = demoMemoryStage("# A\n\n## Current state\nWorks.\n\n\(entries)- **Next:** set `mode`, then test")
        XCTAssertEqual(next?["next"] as? Bool, true)
        XCTAssertEqual(next?["text"] as? String, "set mode, then test")
        let state = demoMemoryStage("# A\n\n## Current state\nReleased in 2.3.0. Nothing is left.\n\n\(entries)- Done: all")
        XCTAssertEqual(state?["next"] as? Bool, false)
        XCTAssertEqual(state?["text"] as? String, "Released in 2.3.0.")
        XCTAssertEqual(demoMemoryStage("## Current state\n- One\n- Two")?["text"] as? String, "One")
        XCTAssertNil(demoMemoryStage("# Only a title"))
    }
}
