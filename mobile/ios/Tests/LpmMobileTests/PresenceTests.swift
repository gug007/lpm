import XCTest
@testable import LpmMobile

final class PresenceTests: XCTestCase {
    func testLeavingTheScreenLetsTheMacHoldOutput() throws {
        let frame = try JSONSerialization.jsonObject(with: Data(Wire.presence(active: false).utf8)) as? NSDictionary
        XCTAssertEqual(frame, ["t": "presence", "active": false, "hold": true])
    }

    func testAnAppThatIsAwaySaysSoAsItSignsIn() throws {
        for away in [false, true] {
            let text = Wire.auth(deviceId: "d-1", token: "tok", phoneId: "p-1", away: away)
            let frame = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
            XCTAssertEqual(frame?["active"] as? Bool, away ? false : nil)
        }
    }
}
