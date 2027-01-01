import XCTest
@testable import LpmMobile

final class TabCommandTests: XCTestCase {
    private func ran(_ o: [String: Any]?) -> TabCommand? {
        TerminalInfo(["id": "api-1", "ran": o as Any]).ran
    }

    func testARunningCommandCountsFromItsStart() {
        let command = ran(["line": "go test ./...", "since": 5_000])
        XCTAssertEqual(command?.line, "go test ./...")
        XCTAssertNil(command?.end)
        XCTAssertEqual(command?.reading(now: 67_000), "Running 1m")
    }

    func testAnEndedOneSaysHowAndWhen() {
        let end = { (code: Int) in self.ran(["line": "make", "code": code, "at": 9_000]) }
        XCTAssertEqual(end(0)?.end, .passed)
        XCTAssertEqual(end(2)?.end, .failed)
        XCTAssertEqual(end(130)?.end, .stopped)
        XCTAssertEqual(end(0)?.reading(now: 14_000), "Passed 5s ago")
    }

    func testATabThatRanNothingHasNone() {
        XCTAssertNil(ran(nil))
    }
}
