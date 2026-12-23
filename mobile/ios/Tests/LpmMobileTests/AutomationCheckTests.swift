import XCTest
@testable import LpmMobile

/// Why an automation's own check failed, and what the agent is told about it.
final class AutomationCheckTests: XCTestCase {
    private func entry(_ fields: [String: Any]) -> AutomationHistoryEntry {
        AutomationHistoryEntry(["at": 1, "result": "completed"].merging(fields) { $1 })
    }

    func testAFailedCheckIsToldTheWayTheDesktopTellsIt() {
        let failed = entry(["verified": false, "verifyCommand": "pnpm test", "verifyExitCode": 1,
                                "verifyOutput": "FAIL a.test\n"])
        XCTAssertTrue(failed.checkFailed)
        XCTAssertEqual(automationCheckExit(failed), "exit 1")
        XCTAssertEqual(automationCheckPrompt(failed), """
        The check that runs after you finish failed (exit 1).

        It ran:
        ```
        pnpm test
        ```

        It said:
        ```
        FAIL a.test
        ```

        Fix what it found, then run it again to make sure it passes.
        """)
    }

    func testAnOlderRunNamesNoCommandAndNoCode() {
        let old = entry(["verified": false])
        XCTAssertEqual(automationCheckExit(old), "")
        XCTAssertEqual(automationCheckPrompt(old), """
        The check that runs after you finish failed.

        It printed nothing.

        Fix what it found, then check your work again.
        """)
    }

    func testBackticksInTheOutputDontEndItsFence() {
        let failed = entry(["verified": false, "verifyOutput": "```js"])
        XCTAssertTrue(automationCheckPrompt(failed).contains("It said:\n````\n```js\n````"))
    }

    func testOnlyAFinishedRunCanFailItsCheck() {
        XCTAssertFalse(entry(["verified": true]).checkFailed)
        XCTAssertFalse(entry(["result": "error", "verified": false]).checkFailed)
        XCTAssertFalse(entry([:]).checkFailed)
    }

    func testTheDefaultAgentIsCalledTheAgent() {
        XCTAssertEqual(automationAgentAddressed(""), "the agent")
        XCTAssertEqual(automationAgentAddressed("codex"), "Codex")
    }
}
