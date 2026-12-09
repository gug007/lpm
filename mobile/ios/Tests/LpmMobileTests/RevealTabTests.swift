import XCTest
@testable import LpmMobile

final class RevealTabTests: XCTestCase {
    func testShowOnAsksTheMacForTheTab() throws {
        let frame = try JSONSerialization.jsonObject(with: Data(Wire.revealTerminal(project: "web", id: "lpm-3").utf8)) as? [String: String]
        XCTAssertEqual(frame, ["t": "revealTerminal", "project": "web", "id": "lpm-3"])
    }

    func testAShowOnTheMacCouldNotDoSaysWhy() {
        guard case .unknown = Wire.Inbound.parse(#"{"t":"revealTerminal","ok":true}"#) else { return XCTFail("a done Show on carries nothing") }
        guard case let .revealTerminal(error) = Wire.Inbound.parse(#"{"t":"revealTerminal","ok":false,"error":"Open the lpm app on your Mac to see this tab there."}"#) else {
            return XCTFail("not read as a failed Show on")
        }
        XCTAssertEqual(error, "Open the lpm app on your Mac to see this tab there.")
    }

    func testTheMacsOpenOnPhoneNamesTheTab() {
        guard case let .openTab(project, id) = Wire.Inbound.parse(#"{"t":"openTab","project":"web","id":"lpm-3"}"#) else {
            return XCTFail("not read as a tab to open")
        }
        XCTAssertEqual(project, "web")
        XCTAssertEqual(id, "lpm-3")
        guard case .unknown = Wire.Inbound.parse(#"{"t":"openTab","project":"web"}"#) else { return XCTFail("a tab it doesn't name opens nothing") }
    }

    func testHandoffCarriesTheTabToAnotherDevice() {
        let term = TerminalInfo(["id": "lpm-3", "project": "web", "label": "Claude"])
        let activity = NSUserActivity(activityType: TabHandoff.activityType)
        TabHandoff.fill(activity, serverId: "srv-1", term: term)
        XCTAssertEqual(activity.title, "Claude")
        XCTAssertTrue(activity.isEligibleForHandoff)
        XCTAssertEqual(TabHandoff.target(activity), NotificationOpenTarget(serverId: "srv-1", project: "web", terminal: "lpm-3"))

        activity.userInfo = ["project": "web", "terminalId": "lpm-3"]
        XCTAssertNil(TabHandoff.target(activity), "a tab from no known Mac isn't opened")
    }
}
