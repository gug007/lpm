import XCTest

/// Waits up to five seconds for `done`, as for Demo Mode's delayed replies.
@MainActor
func until(_ done: () -> Bool, file: StaticString = #filePath, line: UInt = #line) async {
    for _ in 0 ..< 100 where !done() { try? await Task.sleep(for: .milliseconds(50)) }
    XCTAssertTrue(done(), "Timed out", file: file, line: line)
}
