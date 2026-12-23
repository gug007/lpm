import XCTest
@testable import LpmMobile

final class TestReportTests: XCTestCase {
    private func output(_ json: String) throws -> ActionBgOutput {
        let o = try JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any]
        return try XCTUnwrap(ActionBgOutput(o))
    }

    private let failed = #"""
        {"runId":"r","running":false,"success":false,"error":"exit status 1: 1 failed","cwd":"/work/shop/web",
         "tests":{"failedLabel":"1 failed, 1 not run","passedLabel":"4 passed",
          "failures":[{"name":"cart > adds","file":"src/cart.test.ts","line":12,"message":"expected 1 to be 2"},
                      {"name":"src/pay.test.ts","file":"src/pay.test.ts","message":"no such module","tag":"Not run"}],
          "passes":[{"name":"src/list.test.ts","count":4}],"passesNote":"Some more"}}
        """#

    func testReadsWhatTheMacSends() throws {
        let run = try output(failed)
        let report = try XCTUnwrap(run.tests)
        XCTAssertEqual(report.tabs.map(\.label), ["1 failed, 1 not run", "4 passed", "Output"])
        XCTAssertEqual(report.failures.map(\.place), ["src/cart.test.ts:12", "src/pay.test.ts"])
        XCTAssertEqual(report.failures.map(\.tag), ["", "Not run"])
        XCTAssertEqual(report.passes.map(\.count), [4])
        XCTAssertEqual(report.passesNote, "Some more")
        XCTAssertEqual(report.openingTab(success: false), .failed)
        XCTAssertEqual(report.failures[0].paths(from: run.cwd),
                       ["/work/shop/web/src/cart.test.ts", "src/cart.test.ts"])
        XCTAssertEqual(report.failures[0].paths(from: ""), ["src/cart.test.ts"])
    }

    func testOpensOnWhatTellsMost() throws {
        let passes = #""failedLabel":"","passedLabel":"4 passed","failures":[],"passes":[{"name":"a"}]"#
        let report = try XCTUnwrap(output("{\"running\":false,\"tests\":{\(passes)}}").tests)
        XCTAssertEqual(report.tabs.map(\.tab), [.passed, .output])
        XCTAssertEqual(report.openingTab(success: true), .passed)
        XCTAssertEqual(report.openingTab(success: false), .output)
    }

    func testShowsNoTabsWithoutAReportOrWhileItRuns() throws {
        XCTAssertNil(try output(#"{"running":false,"tests":null}"#).tests)
        XCTAssertNil(try output(#"{"running":false}"#).tests)
        XCTAssertNil(try output(failed.replacingOccurrences(of: #""running":false"#, with: #""running":true"#)).tests)
    }
}
