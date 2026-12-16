import XCTest
@testable import LpmMobile

final class PresenceTests: XCTestCase {
    func testLeavingTheScreenLetsTheMacHoldOutput() throws {
        let frame = try JSONSerialization.jsonObject(with: Data(Wire.presence(active: false).utf8)) as? NSDictionary
        XCTAssertEqual(frame, ["t": "presence", "active": false, "hold": true])
    }
}
