import UserNotifications
import XCTest
@testable import LpmMobile

/// Notifications in the Mac's own words, as the service extension fills them in,
/// and what a tap on one opens.
final class MacNoticeContentTests: XCTestCase {
    private func filled(_ payload: [String: Any]) -> UNMutableNotificationContent? {
        let content = UNMutableNotificationContent()
        guard let target = MacNoticeContent.target(of: payload),
              MacNoticeContent.fill(content, from: payload, target: target) else { return nil }
        return content
    }

    func testAMailAccountThatStoppedListeningShowsAsGivenAndOpensItsMac() throws {
        let content = try XCTUnwrap(filled([
            "serverId": "srv-2", "target": "keepAwake",
            "title": "Support on Studio stopped listening for mail",
            "body": "Gmail no longer accepts its app password. Triage support mail won't start until you fix it.",
            "ts": 7, "key": "mail:a1",
        ]))
        XCTAssertEqual(content.title, "Support on Studio stopped listening for mail")
        XCTAssertEqual(content.body,
                       "Gmail no longer accepts its app password. Triage support mail won't start until you fix it.")
        let target = try XCTUnwrap(NotificationOpenTarget(userInfo: content.userInfo))
        XCTAssertEqual(target.kind, .keepAwake)
        XCTAssertEqual(target.serverId, "srv-2")
        XCTAssertEqual(target.project, "")
    }

    func testANoticeWithoutWhatItsTargetNeedsIsNotFilledIn() {
        XCTAssertNil(filled(["target": "keepAwake", "body": "No title"]))
        XCTAssertNil(filled(["target": "ci", "title": "lpm · main"]))
        XCTAssertNil(filled(["target": "openTab", "title": "lpm", "project": "lpm"]))
        XCTAssertNil(filled(["target": "mail", "title": "Not a target"]))
    }

    func testACommandsEndOpensItsTabOrItsProject() throws {
        let payload: [String: Any] = ["serverId": "srv-1", "target": "tellWhen", "project": "lpm", "title": "lpm",
                                      "body": "npm test succeeded after 5s."]
        let project = try XCTUnwrap(filled(payload))
        XCTAssertEqual(project.userInfo["target"] as? String, "project")
        let tab = try XCTUnwrap(filled(payload.merging(["terminalId": "lpm-3"]) { $1 }))
        XCTAssertEqual(NotificationOpenTarget(userInfo: tab.userInfo),
                       NotificationOpenTarget(serverId: "srv-1", project: "lpm", terminal: "lpm-3"))
        XCTAssertEqual(tab.threadIdentifier, "lpm")
    }
}
