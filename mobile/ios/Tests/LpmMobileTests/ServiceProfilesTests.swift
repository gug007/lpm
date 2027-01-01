import XCTest
@testable import LpmMobile

final class ServiceProfilesTests: XCTestCase {
    private func sent(_ profiles: [String]?) -> [String: Any] {
        let text = Wire.saveService(project: "shop", key: "mailer", payload: ["cmd": "npm run mail"],
                                    previousKey: nil, profiles: profiles)
        return (try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]) ?? [:]
    }

    func testASaveNamesEveryProfileOrLeavesThemAlone() {
        XCTAssertEqual(sent(["default"])["profiles"] as? [String], ["default"])
        XCTAssertEqual(sent([])["profiles"] as? [String], [])
        XCTAssertNil(sent(nil)["profiles"])
    }
}
