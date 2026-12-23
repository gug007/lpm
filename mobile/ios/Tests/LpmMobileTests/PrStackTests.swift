import XCTest
@testable import LpmMobile

final class PrStackTests: XCTestCase {
    private func stack(_ o: [String: Any]?) -> PrStack? {
        var pr: [String: Any] = ["number": 423]
        pr["stack"] = o
        return WaitingPr(pr)?.stack
    }

    func testSaysItsPlaceAndWhatItIsBuiltOn() {
        XCTAssertEqual(stack(["place": 1, "of": 2, "base": "main"])?.label, "1 of 2 · merges into main")
        XCTAssertEqual(stack(["place": 2, "of": 2, "on": 418, "base": "retries"])?.label, "2 of 2 · on #418")
    }

    func testOneAloneOrFromAnOlderMacHasNone() {
        XCTAssertNil(stack(nil))
        XCTAssertNotNil(WaitingPr(["number": 423]))
    }
}
