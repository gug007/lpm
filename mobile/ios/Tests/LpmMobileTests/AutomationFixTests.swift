import UIKit
import XCTest
@testable import LpmMobile

final class AutomationFixTests: XCTestCase {
    private let failed = " ✓ a.test\n ✗ b.test (1 failed)\n   → expected 1, got 2\n\n Tests  1 failed"

    private func entry(_ at: Int, _ result: String, _ output: String) -> AutomationHistoryEntry {
        AutomationHistoryEntry(["at": at, "result": result, "output": output, "durationSecs": 61])
    }

    private func job(_ kind: String = "cmd") -> AutomationJob {
        AutomationJob(["id": "n", "project": "a", "label": "Nightly tests", "runKind": kind,
                       "description": "npm test", "enabled": true, "valid": true])
    }

    func testAFailedRunSaysItsFirstErrorLine() {
        XCTAssertEqual(automationFailedLine(entry(1, "error", failed), runKind: "cmd"), "✗ b.test (1 failed)")
        XCTAssertEqual(automationFailedLine(entry(1, "timed-out", "one\n two \n\n"), runKind: "cmd"), "two")
        XCTAssertNil(automationFailedLine(entry(1, "completed", failed), runKind: "cmd"))
        XCTAssertNil(automationFailedLine(entry(1, "canceled", failed), runKind: "cmd"))
        XCTAssertNil(automationFailedLine(entry(1, "error", failed), runKind: "prompt"))
        XCTAssertNil(automationFailedLine(entry(1, "error", ""), runKind: "cmd"))
    }

    func testOnlyTheNewestFailedCommandCanBeFixed() {
        func offers(_ entries: [AutomationHistoryEntry], _ at: Int, _ kind: String = "cmd") -> Bool {
            let threads = automationThreads(entries)
            return automationOffersFix(job(kind), threads, threads.first { $0.root.at == at }!)
        }
        XCTAssertTrue(offers([entry(1, "completed", "ok"), entry(2, "error", failed)], 2))
        XCTAssertFalse(offers([entry(1, "error", failed), entry(2, "completed", "ok")], 1))
        XCTAssertFalse(offers([entry(1, "completed", "ok")], 1))
        XCTAssertFalse(offers([entry(1, "canceled", failed)], 1))
        XCTAssertFalse(offers([entry(1, "error", "")], 1))
        XCTAssertFalse(offers([entry(1, "error", failed)], 1, "prompt"))
    }

    func testTheAgentIsToldTheCommandAndWhatItPrinted() {
        XCTAssertEqual(automationFixPrompt(job(), entry(1, "error", "boom\nbang")), """
        The “Nightly tests” automation runs `npm test` in this project, and it failed. What it printed:

        ```
        boom
        bang
        ```

        Find the cause and fix it.
        """)
        let long = automationFixPrompt(job(), entry(1, "timed-out", (1...150).map(String.init).joined(separator: "\n")))
        XCTAssertTrue(long.contains("it was stopped because it ran too long. The last 100 lines it printed:\n\n```\n51\n"))
    }

    func testAWrappedLineIsSetInAndCopiesAsPrinted() {
        XCTAssertEqual(WrappedLogText.hang("abc"), 2)
        XCTAssertEqual(WrappedLogText.hang("   → abc"), 5)
        XCTAssertEqual(WrappedLogText.hang("\tabc"), 6)
        XCTAssertEqual(WrappedLogText.hang(String(repeating: " ", count: 60) + "abc"), 10)
        let font = UIFont.monospacedSystemFont(ofSize: 11, weight: .regular)
        XCTAssertEqual(WrappedLogText.attributed(failed, font: font).string, failed)
    }
}
