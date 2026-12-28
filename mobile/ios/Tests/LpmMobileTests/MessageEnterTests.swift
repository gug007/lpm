import XCTest
@testable import LpmMobile

final class MessageEnterTests: XCTestCase {
    func testSaysItSendsAMessageAndWhetherItIsPressedAgain() throws {
        for again in [false, true] {
            let sent = Data(Wire.enter(id: "api-1", again: again).utf8)
            let frame = try XCTUnwrap(JSONSerialization.jsonObject(with: sent) as? [String: Any])
            XCTAssertEqual(frame["t"] as? String, "in")
            XCTAssertEqual(frame["id"] as? String, "api-1")
            XCTAssertEqual(frame["d"] as? String, "\r")
            XCTAssertEqual(frame["again"] as? Bool, again)
        }
        XCTAssertFalse(Wire.input(id: "api-1", data: "\r").contains("again"))
    }
}
