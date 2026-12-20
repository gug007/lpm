import XCTest
@testable import LpmMobile

final class PullRequestNumberTests: XCTestCase {
    func testReadsTheNumberFromAnAddress() {
        XCTAssertEqual(pullRequestNumber("https://github.com/acme/web/pull/42"), 42)
        XCTAssertEqual(pullRequestNumber("https://github.com/acme/web/pull/42/checks"), 42)
        XCTAssertEqual(pullRequestNumber("https://gitlab.com/acme/api/-/merge_requests/7"), 7)
        XCTAssertNil(pullRequestNumber("https://github.com/acme/pull"))
        XCTAssertNil(pullRequestNumber(""))
    }
}
