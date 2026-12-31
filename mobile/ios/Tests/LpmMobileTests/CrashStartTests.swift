import XCTest
@testable import LpmMobile

final class CrashStartTests: XCTestCase {
    func testACrashIsReadFromItsLastError() {
        let crash = CrashStart(log: "ready\nError: first\n    at a.ts:1\nback up\n\nTypeError: second\n    at b.ts:2\n\nNode.js v22\n")
        XCTAssertEqual(crash.line, 5)
        XCTAssertEqual(crash.before, "ready\nError: first\n    at a.ts:1\nback up\n")
    }

    func testOneThatPrintedNoErrorIsReadFromItsLastLines() {
        let log = (1...20).map { "line \($0)" }.joined(separator: "\n") + "\n\n"
        XCTAssertEqual(CrashStart(log: log).line, 14)
    }

    func testAShortLogIsReadFromItsStart() {
        XCTAssertEqual(CrashStart(log: "bye\n"), CrashStart(log: ""))
        XCTAssertEqual(CrashStart(log: "bye\n").line, 0)
    }
}
